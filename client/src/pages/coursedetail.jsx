import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { InView } from "../components/motion-primitives/in-view";
import { loadCheckout } from "../utils/loadCheckout";

const API_URL = import.meta.env.VITE_API_URL;

const CourseDetail = () => {
  const { courseId } = useParams();
  const navigate = useNavigate();

  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [isEnrolled, setIsEnrolled] = useState(false);
  const [error, setError] = useState("");

  // ========================================
  // FETCH COURSE FROM DATABASE
  // ========================================

  useEffect(() => {
    const fetchCourse = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `${API_URL}/api/courses/${courseId}`,
          {
            cache: "no-store",
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Course not found"
          );
        }

        setCourse(data.course);
      } catch (error) {
        console.error("Course fetch error:", error);
        setError("Course could not be loaded.");
      } finally {
        setLoading(false);
      }
    };

    fetchCourse();
  }, [courseId]);


  // ========================================
  // CHECK IF USER IS ALREADY ENROLLED
  // ========================================

  useEffect(() => {
    const checkEnrollment = async () => {
      const token = localStorage.getItem(
        "genlearningToken"
      );

      if (!token) {
        return;
      }

      try {
        await checkPayment(course.id).catch(error => setError(error.message));
        const response = await fetch(
          `${API_URL}/api/enrollments/my`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const data = await response.json();

        if (response.ok && data.success) {
          const enrolled = data.courses.some(
            (item) => item.id === course?.id
          );

          setIsEnrolled(enrolled);
        }
      } catch (error) {
        console.error(
          "Enrollment check error:",
          error
        );
      }
    };

    if (course) {
      checkEnrollment();
    }
  }, [course]);


  // ========================================
  // ENROLL
  // ========================================

  const checkPayment = async (id = course.id) => {
    const response = await fetch(API_URL + "/api/payments/reconcile", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + localStorage.getItem("genlearningToken") },
      body: JSON.stringify({ courseId: id }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Unable to check payment. Please retry.");
    if (data.enrolled) setIsEnrolled(true);
    return data.enrolled;
  };
  const retryPayment = async () => {
    setEnrolling(true);
    try {
      if (await checkPayment()) { setError(""); navigate("/dashboard"); }
      else setError("Payment has not been confirmed yet. If money was deducted, wait and check again before paying.");
    } catch (error) { setError(error.message); }
    finally { setEnrolling(false); }
  };

  const handleEnroll = async () => {
    const token = localStorage.getItem(
      "genlearningToken"
    );

    // User is not logged in
    if (!token) {
      navigate("/login");
      return;
    }

    // Already enrolled
    if (isEnrolled) {
      navigate("/dashboard");
      return;
    }

    try {
      setEnrolling(true);
      setError("");
      if (await checkPayment()) { setEnrolling(false); navigate("/dashboard"); return; }
      await loadCheckout();

      // ========================================
      // CREATE RAZORPAY ORDER
      // ========================================

      const orderResponse = await fetch(
        `${API_URL}/api/payments/create-order`,
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            courseId: course.id,
          }),
        }
      );

      const orderData = await orderResponse.json();

      if (!orderResponse.ok) {
        throw new Error(
          orderData.message ||
            "Failed to create payment order"
        );
      }

      // ========================================
      // OPEN RAZORPAY CHECKOUT
      // ========================================

      const options = {
        key: orderData.keyId,

        amount: orderData.order.amount,

        currency: orderData.order.currency,

        name: "GEN Learning",

        description: course.title,

        order_id: orderData.order.id,

        modal: { ondismiss: () => setEnrolling(false) },
        handler: async function (response) {
          try {
          // ========================================
          // VERIFY PAYMENT
          // ========================================

          const verifyResponse = await fetch(
            `${API_URL}/api/payments/verify-payment`,
            {
              method: "POST",

              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },

              body: JSON.stringify({
                courseId: course.id,
                razorpay_order_id:
                  response.razorpay_order_id,
                razorpay_payment_id:
                  response.razorpay_payment_id,
                razorpay_signature:
                  response.razorpay_signature,
              }),
            }
          );

          const verifyData =
            await verifyResponse.json();

          if (!verifyResponse.ok) {
            throw new Error(
              verifyData.message ||
                "Payment verification failed"
            );
          }

          setIsEnrolled(true);

          navigate("/dashboard");
          } catch (error) {
            setError("Payment confirmation could not be completed. Use Check payment before paying again.");
          } finally { setEnrolling(false); }
        },

        prefill: {
          name: "",
          email: "",
        },

        theme: {
          color: "#000000",
        },
      };

      const razorpay =
        new window.Razorpay(options);

      razorpay.open();

      razorpay.on(
        "payment.failed",
        function () {
          setError(
            "Payment failed. Please try again."
          );
          setEnrolling(false);
        }
      );
    } catch (error) {
      console.error(
        "Payment error:",
        error
      );

      setError(
        error.message ||
          "Unable to start payment."
      );

      setEnrolling(false);
    }
  };


  // ========================================
  // LOADING
  // ========================================

  if (loading) {
    return (
      <main className="course-not-found">
        <div>
          <span className="section-eyebrow">
            LOADING COURSE
          </span>

          <h1>
            Loading...
          </h1>

          <p>
            Please wait while we load the course.
          </p>
        </div>
      </main>
    );
  }


  // ========================================
  // COURSE NOT FOUND
  // ========================================

  if (!course) {
    return (
      <main className="course-not-found">
        <div>

          <span className="section-eyebrow">
            COURSE NOT FOUND
          </span>

          <h1>
            This course
            <span> doesn't exist.</span>
          </h1>

          <p>
            {error ||
              "The course you are looking for could not be found."}
          </p>

          <Link to="/courses">
            ← Back to Courses
          </Link>

        </div>
      </main>
    );
  }


  return (
    <main className="course-detail-page">
      {error && <div role="alert" className="course-detail-container"><p>{error}</p></div>}
      {!isEnrolled && localStorage.getItem("genlearningToken") && <div className="course-detail-container"><button type="button" disabled={enrolling} onClick={retryPayment}>Check payment</button></div>}

      {/* ========================================
          HERO
      ======================================== */}

      <section className="course-detail-hero">

        <div className="course-detail-container">

          {/* BREADCRUMB */}

          <InView
            className="course-detail-breadcrumb"
            variants={{
              hidden: {
                opacity: 0,
                y: 20,
                filter: "blur(4px)",
              },
              visible: {
                opacity: 1,
                y: 0,
                filter: "blur(0px)",
              },
            }}
            transition={{
              duration: 0.8,
              ease: "easeInOut",
            }}
            viewOptions={{
              margin: "0px 0px -60px 0px",
            }}
          >
            <Link to="/">
              Home
            </Link>

            <span>/</span>

            <Link to="/courses">
              Courses
            </Link>

            <span>/</span>

            <span>
              {course.title}
            </span>
          </InView>


          <div className="course-detail-grid">

            {/* ========================================
                LEFT CONTENT
            ======================================== */}

            <InView
              className="course-detail-content"
              variants={{
                hidden: {
                  opacity: 0,
                  x: -35,
                  filter: "blur(4px)",
                },
                visible: {
                  opacity: 1,
                  x: 0,
                  filter: "blur(0px)",
                },
              }}
              transition={{
                duration: 1.1,
                ease: "easeInOut",
              }}
              viewOptions={{
                margin: "0px 0px -80px 0px",
              }}
            >
              <span className="section-eyebrow">
                {course.category}
              </span>

              <h1>
                {course.title}
              </h1>

              <p className="course-detail-description">
                {course.description}
              </p>


              {/* COURSE META */}

              <div className="course-detail-meta">

                <div>
                  <span>
                    LEVEL
                  </span>

                  <strong>
                    {course.level}
                  </strong>
                </div>


                <div>
                  <span>
                    DURATION
                  </span>

                  <strong>
                    {course.duration}
                  </strong>
                </div>


                <div>
                  <span>
                    LESSONS
                  </span>

                  <strong>
                    {course.lessons}
                  </strong>
                </div>


                <div>
                  <span>
                    STUDENTS
                  </span>

                  <strong>
                    {course.students}
                  </strong>
                </div>

              </div>

            </InView>


            {/* ========================================
                PRICE CARD
            ======================================== */}

            <InView
              className="course-detail-price-card"
              variants={{
                hidden: {
                  opacity: 0,
                  x: 35,
                  scale: 0.97,
                  filter: "blur(4px)",
                },
                visible: {
                  opacity: 1,
                  x: 0,
                  scale: 1,
                  filter: "blur(0px)",
                },
              }}
              transition={{
                duration: 1.1,
                delay: 0.15,
                ease: "easeInOut",
              }}
              viewOptions={{
                margin: "0px 0px -80px 0px",
              }}
            >

              <div className="course-detail-course-icon">
                {"</>"}
              </div>


              <span className="course-price-label">
                COURSE PRICE
              </span>


              <div className="course-price">

                <strong>
                  ₹
                  {Number(course.price).toLocaleString(
                    "en-IN"
                  )}
                </strong>

                {course.old_price && (
                  <del>
                    ₹
                    {Number(
                      course.old_price
                    ).toLocaleString("en-IN")}
                  </del>
                )}

              </div>


              <p>
                Lifetime access • Certificate included
              </p>


              {/* ENROLL BUTTON */}

              {!isEnrolled ? (
                <button
                  type="button"
                  className="course-enroll-btn"
                  onClick={handleEnroll}
                  disabled={enrolling}
                >
                  {enrolling
                    ? "Enrolling..."
                    : "Enroll Now"}

                  <span>→</span>
                </button>
              ) : (
                <span className="course-secure-text">
                  You are already enrolled in this course
                </span>
              )}

            </InView>

          </div>

        </div>

      </section>


      {/* ========================================
          COURSE INFORMATION
      ======================================== */}

      <section className="course-detail-main">

        <div className="course-detail-container">

          <div className="course-content-grid">

            {/* COURSE OVERVIEW */}

            <InView
              variants={{
                hidden: {
                  opacity: 0,
                  x: -30,
                  filter: "blur(4px)",
                },
                visible: {
                  opacity: 1,
                  x: 0,
                  filter: "blur(0px)",
                },
              }}
              transition={{
                duration: 1,
                ease: "easeInOut",
              }}
              viewOptions={{
                margin: "0px 0px -80px 0px",
              }}
            >
              <span className="section-eyebrow">
                COURSE OVERVIEW
              </span>

              <h2>
                Learn what
                <span> matters.</span>
              </h2>

              <p className="course-detail-description">
                {course.description}
              </p>


              <div className="course-skills">

                <div className="course-skill">
                  <span>01</span>

                  <strong>
                    Practical Learning
                  </strong>
                </div>

                <div className="course-skill">
                  <span>02</span>

                  <strong>
                    Project-Based Development
                  </strong>
                </div>

                <div className="course-skill">
                  <span>03</span>

                  <strong>
                    Industry Relevant Skills
                  </strong>
                </div>

                <div className="course-skill">
                  <span>04</span>

                  <strong>
                    Hands-on Practice
                  </strong>
                </div>

              </div>

            </InView>


            {/* COURSE CONTENT */}

            <InView
              className="course-modules-card"
              variants={{
                hidden: {
                  opacity: 0,
                  x: 30,
                  scale: 0.97,
                  filter: "blur(4px)",
                },
                visible: {
                  opacity: 1,
                  x: 0,
                  scale: 1,
                  filter: "blur(0px)",
                },
              }}
              transition={{
                duration: 1,
                delay: 0.15,
                ease: "easeInOut",
              }}
              viewOptions={{
                margin: "0px 0px -80px 0px",
              }}
            >
              <span className="section-eyebrow">
                COURSE CONTENT
              </span>

              <h3>
                Course information
              </h3>


              <div className="course-modules">

                <div className="course-module">

                  <span>
                    01
                  </span>

                  <strong>
                    Course Level
                  </strong>

                  <span>
                    {course.level}
                  </span>

                </div>


                <div className="course-module">

                  <span>
                    02
                  </span>

                  <strong>
                    Duration
                  </strong>

                  <span>
                    {course.duration}
                  </span>

                </div>


                <div className="course-module">

                  <span>
                    03
                  </span>

                  <strong>
                    Lessons
                  </strong>

                  <span>
                    {course.lessons}
                  </span>

                </div>


                <div className="course-module">

                  <span>
                    04
                  </span>

                  <strong>
                    Students
                  </strong>

                  <span>
                    {course.students}
                  </span>

                </div>

              </div>

            </InView>

          </div>

        </div>

      </section>


      {/* ========================================
          CTA
      ======================================== */}

      <section className="course-detail-cta">

        <div className="course-detail-container">

          <InView
            variants={{
              hidden: {
                opacity: 0,
                y: 30,
                filter: "blur(4px)",
              },
              visible: {
                opacity: 1,
                y: 0,
                filter: "blur(0px)",
              },
            }}
            transition={{
              duration: 1,
              ease: "easeInOut",
            }}
            viewOptions={{
              margin: "0px 0px -80px 0px",
            }}
          >
            <span className="section-eyebrow">
              READY TO START?
            </span>

            <h2>
              Start building your
              <span> future.</span>
            </h2>

            <p>
              Join the course and start learning today.
            </p>


            {!isEnrolled && (
              <button
                type="button"
                className="course-cta-btn"
                onClick={handleEnroll}
                disabled={enrolling}
              >
                {enrolling
                  ? "Enrolling..."
                  : "Enroll Now →"}
              </button>
            )}

          </InView>

        </div>

      </section>

    </main>
  );
};

export default CourseDetail;
