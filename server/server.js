const express = require("express");
const cors = require("cors");
require("dotenv").config();
const helmet = require("helmet");
const db = require("./config/db");
const coursesRoutes = require("./routes/courses");
const authRoutes = require("./routes/authRoutes");
const enrollmentRoutes = require("./routes/enrollments");
const contactRoutes = require("./routes/contactRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const mentoringRoutes = require("./routes/mentoringRoutes");
const keepAliveRoute = require("./routes/keepAlive");
const app = express();
app.use(helmet());
 


// ========================================
// MIDDLEWARE
// ========================================

app.use(
  cors({
    origin: [
      "http://localhost:5173",
      "https://genlearning.in",
      "https://www.genlearning.in"
    ],
    credentials: true
  })
);

app.post("/api/payments/webhook", express.raw({ type: "application/json", limit: "100kb" }), paymentRoutes.webhook);
app.use(express.json({ limit: "20kb" }));
app.use("/api/courses", coursesRoutes);
app.use(
  "/api/auth",
  authRoutes
);
app.use(
  "/api/enrollments",
  enrollmentRoutes
);

app.use(
  "/api/contact",
  contactRoutes
);

app.use(
  "/api/payments",
  paymentRoutes
);

app.use("/api/mentoring", 
  mentoringRoutes
);

app.use("/api/keepalive", keepAliveRoute);

// ========================================
// TEST ROUTE
// ========================================

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "GEN Learning API is running",
  });
});

 

app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "OK",
    message: "GenLearning API is running"
  });
});
// ========================================
// SERVER
// ========================================

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(
    `GEN Learning server running on port ${PORT}`
  );
});
