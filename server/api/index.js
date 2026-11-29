require("dotenv").config();

const connectDB = require("./config/db");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const { recoverInterruptedScans } = require("./services/scanRunner");

// Import Routes
const authRoutes = require("./routes/auth.routes");
const projectRoutes = require("./routes/project.routes");
const scanRoutes = require("./routes/scan.routes");
const dashboardRoutes = require("./routes/dashboardRoutes");

const app = express();

// Vercel sets this on every serverless invocation. A serverless function is frozen
// the moment it sends its response, so anything that must outlive a request
// (app.listen, background scan recovery) only makes sense on a long-lived host.
const IS_SERVERLESS = !!process.env.VERCEL;

// Connect to Database
connectDB();

// Scans left mid-flight by a previous process can never resume. Only a persistent
// host actually has a "startup" to recover from — on serverless every invocation
// would re-run this and fail scans that are legitimately running elsewhere.
if (!IS_SERVERLESS) {
    recoverInterruptedScans().catch(err => {
        console.error("Failed to recover interrupted scans:", err.message);
    });
}

// Behind a hosting proxy the client address arrives in X-Forwarded-For; rate limits need it.
if (process.env.TRUST_PROXY || IS_SERVERLESS) {
    app.set("trust proxy", Number(process.env.TRUST_PROXY) || 1);
}

// Middleware
app.use(helmet());
app.use(express.json({ limit: "100kb" }));

// Origins come from env so a new frontend deployment does not require a code change.
// CLIENT_ORIGINS is a comma-separated list; the defaults cover local dev + the
// current Vercel frontend.
const DEFAULT_ORIGINS = [
    "https://code-chronicle-repo.vercel.app",
    "http://localhost:5173",
    "http://localhost:4173",
];

const allowedOrigins = (process.env.CLIENT_ORIGINS || "")
    .split(",")
    .map(o => o.trim())
    .filter(Boolean);

const corsOptions = {
    origin: allowedOrigins.length ? allowedOrigins : DEFAULT_ORIGINS,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
};

app.use(cors(corsOptions));

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/scans", scanRoutes);
app.use("/api/dashboard", dashboardRoutes);

// Health Check
app.get("/", (req, res) => {
    res.send("server is working");
});

app.get("/health", (req, res) => {
    res.status(200).json({ status: "OK" });
});

// Unknown /api route → JSON 404 instead of Express's HTML error page, so the
// frontend's fetch wrapper always has a { message } body to surface.
app.use("/api", (req, res) => {
    res.status(404).json({ message: `No API route for ${req.method} ${req.originalUrl}` });
});

// Global Error Handler
app.use(require("./middleware/error.middleware"));

const PORT = process.env.PORT || 5000;

// Only bind a port on a persistent host (local, Render, a container). On Vercel the
// exported app IS the handler — calling listen() there binds a port inside the
// lambda for no reason and can throw EADDRINUSE on a warm re-invocation.
if (!IS_SERVERLESS) {
    app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
    });
}

// Vercel ke liye
module.exports = app;