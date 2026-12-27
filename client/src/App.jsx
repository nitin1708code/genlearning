import React, { lazy, Suspense } from "react";

import {
  BrowserRouter,
  Routes,
  Route,
} from "react-router-dom";

import MainLayout from "./layouts/MainLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import ScrollToTop from "./components/ScrollToTop";
import RouteSeo from "./components/RouteSeo";

function lazyGooglePage(loadPage) {
  return lazy(async () => {
    const [{ default: Page }, { GoogleOAuthProvider }] = await Promise.all([
      loadPage(),
      import("@react-oauth/google"),
    ]);
    return {
      default: () => (
        <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}>
          <Page />
        </GoogleOAuthProvider>
      ),
    };
  });
}

// Lazy-loaded pages
const loadHome = () => import("./pages/Home");
const initialHome = window.location.pathname === "/" ? loadHome() : null;
const Home = lazy(() => initialHome ?? loadHome());
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const Terms = lazy(() => import("./pages/Terms"));
const Mentoring = lazy(() => import("./pages/Mentoring"));
const MyBookings = lazy(() => import("./pages/MyBookings"));
const MentoringBooking = lazy(() => import("./pages/MentoringBooking"));
const Training = lazy(() => import("./pages/Training"));
const MyPackages = lazy(() => import("./pages/MyPackages"));
const MentorPopup = lazy(() => import("./components/MentorPopup"));
const Courses = lazy(() => import("./pages/Courses"));
const CourseDetail = lazy(() => import("./pages/coursedetail"));
const Services = lazy(() => import("./pages/Services"));
const ServiceDetails = lazy(() => import("./pages/ServiceDetails"));
const Projects = lazy(() => import("./pages/Projects"));
const ProjectDetails = lazy(() => import("./pages/ProjectDetails"));
const About = lazy(() => import("./pages/About"));
const Contact = lazy(() => import("./pages/Contact"));
const Login = lazyGooglePage(() => import("./pages/Login"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Register = lazyGooglePage(() => import("./pages/Register"));
const Profile = lazy(() => import("./pages/Profile"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));



const PageLoader = () => (
  <div
    style={{
      minHeight: "60vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    Loading...
  </div>
);


const App = () => {
  return (
    <BrowserRouter>

  <ScrollToTop />

  <RouteSeo />

  <Suspense fallback={null}><MentorPopup /></Suspense>

  <Suspense fallback={<PageLoader />}>

        <Routes>
          <Route path="*" element={<main style={{ padding: "4rem" }}><h1>Page not found</h1><a href="/">Return to home</a></main>} />

          <Route element={<MainLayout />}>

            <Route
              path="/"
              element={<Home />}
            />

            <Route
              path="/courses"
              element={<Courses />}
            />

            <Route
              path="/courses/:courseId"
              element={<CourseDetail />}
            />

            <Route
              path="/services"
              element={<Services />}
            />

            <Route
              path="/services/:serviceSlug"
              element={<ServiceDetails />}
            />

            <Route
              path="/projects"
              element={<Projects />}
            />

            <Route
              path="/projects/:projectSlug"
              element={<ProjectDetails />}
            />

            <Route
              path="/about"
              element={<About />}
            />

            <Route
              path="/contact"
              element={<Contact />}
            />

            <Route
  path="/mentoring"
  element={<Mentoring />}
/>
<Route path="/training" element={<Training />} />
<Route
  path="/mentoring/book"
  element={<MentoringBooking />}
/>

            <Route
  path="/privacy"
  element={<PrivacyPolicy />}
/>

<Route
  path="/terms"
  element={<Terms />}
/>

            <Route element={<ProtectedRoute />}>

              <Route
                path="/dashboard"
                element={<Dashboard />}
              />
<Route
  path="/my-packages"
  element={<MyPackages />}
/>
              <Route
                path="/profile"
                element={<Profile />}
              />

                <Route
    path="/my-bookings"
    element={<MyBookings />}
  />

            </Route>

          </Route>


          <Route
            path="/register"
            element={<Register />}
          />

          <Route
            path="/login"
            element={<Login />}
          />

          <Route
            path="/forgot-password"
            element={<ForgotPassword />}
          />

        </Routes>

      </Suspense>

    </BrowserRouter>
  );
};

export default App;
