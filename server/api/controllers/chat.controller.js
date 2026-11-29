// api/controllers/chat.controller.js
const Analysis = require("../models/Analysis");
const ChatMessage = require("../models/ChatMessage");
const Finding = require("../models/Finding");
const SourceFile = require("../models/SourceFile");
const { getOwnedProject } = require("./project.controller");
const { getOwnedFinding } = require("./analysis.controller");
const { createChatPrompt } = require("../services/chat/context");
const { router } = require("../services/ai/router");
const { AppError } = require("../utils/errors");

const MAX_MESSAGE_CHARS = 8000;

exports.getMessages = async (req, res) => {
  const project = await getOwnedProject(req);
  const messages = await ChatMessage.find({ project: project._id })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  res.json({ messages: messages.reverse() });
};

exports.clearMessages = async (req, res) => {
  const project = await getOwnedProject(req);
  await ChatMessage.deleteMany({ project: project._id });
  res.json({ cleared: true });
};

/**
 * Streams the assistant's reply as server-sent events:
 *   token {text} · done {message} · error {message}
 */
exports.sendMessage = async (req, res) => {
  const project = await getOwnedProject(req);
  const question = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!question) throw new AppError(400, "message is required");
  if (question.length > MAX_MESSAGE_CHARS) throw new AppError(413, `Messages are limited to ${MAX_MESSAGE_CHARS} characters`);

  const focus = req.body.findingId ? await getOwnedFinding(project, req.body.findingId) : null;

  const [analysis, findings, files, history] = await Promise.all([
    Analysis.findOne({ project: project._id }).lean(),
    Finding.find({ project: project._id, status: "open" }).sort({ rank: 1 }).limit(60).lean(),
    SourceFile.find({ project: project._id }).select("path content").lean(),
    ChatMessage.find({ project: project._id }).sort({ createdAt: -1 }).limit(10).lean()
  ]);
  if (!analysis) throw new AppError(409, "Run a scan first so the assistant has your code to work with");

  await ChatMessage.create({
    project: project._id, user: req.user._id, role: "user", content: question, finding: focus?._id
  });

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no"
  });
  const send = (event, data) => {
    if (!res.writableEnded && !res.destroyed) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  // Stop generating when the reader goes away.
  const abort = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) abort.abort();
  });
  const heartbeat = setInterval(() => {
    if (!res.destroyed) res.write(": keep-alive\n\n");
  }, 15000);

  try {
    const prompt = createChatPrompt({
      project, analysis, findings, files, history: history.reverse(), question, focus
    });
    const result = await router.stream({
      build: prompt.build,
      signal: abort.signal,
      onToken: text => send("token", { text })
    });

    if (result.text) {
      const message = await ChatMessage.create({
        project: project._id,
        user: req.user._id,
        role: "assistant",
        content: result.text,
        finding: focus?._id,
        contextFiles: prompt.used,
        provider: `${result.provider}:${result.model}`,
        interrupted: !result.complete
      });
      send("done", { message });
    }
  } catch (error) {
    // Headers are already sent, so the error has to travel inside the stream.
    console.error("Assistant reply failed:", error.message);
    send("error", {
      message: error.name === "AiUnavailableError"
        ? "All AI providers are busy or unavailable right now. Please try again in a minute."
        : "The assistant could not complete that reply."
    });
  } finally {
    clearInterval(heartbeat);
    if (!res.writableEnded) res.end();
  }
};
