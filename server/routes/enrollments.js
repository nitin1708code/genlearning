const express = require("express");

const router = express.Router();

const db = require("../config/db");
const protect = require("../middleware/authMiddleware");


// ========================================
// ENROLL IN COURSE
// ========================================

router.post("/:courseId", protect, async (req, res) => {

  return res.status(403).json({ success: false, message: "Please complete checkout to enroll in a course." });

});


// ========================================
// GET MY ENROLLED COURSES
// ========================================

router.get("/my", protect, async (req, res) => {

  try {

    const userId = req.user.userId;


    const [courses] = await db.query(
      `
      SELECT
        c.id,
        c.title,
        c.slug,
        c.category,
        c.description,
        c.level,
        c.duration,
        c.lessons,
        c.students,
        c.price,
        c.old_price,
        e.progress,
        e.enrolled_at

      FROM enrollments e

      INNER JOIN courses c
        ON e.course_id = c.id

      WHERE e.user_id = ?

      ORDER BY e.enrolled_at DESC
      `,
      [userId]
    );


    res.json({
      success: true,
      courses,
    });


  } catch (error) {

    console.error(
      "My courses fetch error:",
      error
    );

    res.status(500).json({
      success: false,
      message: "Failed to fetch enrolled courses",
    });

  }

});


module.exports = router;