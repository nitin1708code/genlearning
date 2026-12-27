import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const site = "https://www.genlearning.in";
const pages = {
  "/": ["GEN Learning | Practical Courses and Digital Services", "Learn practical technology skills, explore courses and mentoring, and find digital services from GEN Learning."],
  "/courses": ["IT Courses | GEN Learning", "Explore practical IT and coding courses at GEN Learning."],
  "/services": ["Digital Services | GEN Learning", "Explore website, web app, design and other digital services from GEN Learning."],
  "/projects": ["Projects | GEN Learning", "Explore digital projects and case studies from GEN Learning."],
  "/about": ["About GEN Learning", "Learn about GEN Learning and our approach to practical education and digital solutions."],
  "/contact": ["Contact GEN Learning", "Get in touch with GEN Learning about courses, mentoring and digital services."],
  "/mentoring": ["Online Mentoring | GEN Learning", "Get one-to-one study guidance and mentoring with GEN Learning."],
  "/training": ["Training | GEN Learning", "Explore practical training opportunities at GEN Learning."],
  "/privacy": ["Privacy Policy | GEN Learning", "Read how GEN Learning handles your information."],
  "/terms": ["Terms and Conditions | GEN Learning", "Read the terms for using GEN Learning services."],
};

export default function RouteSeo() {
  const { pathname } = useLocation();
  const path = pathname === "/" ? "/" : pathname.replace(/\/$/, "");
  const [title, description] = pages[path] || ["GEN Learning", "Practical learning, mentoring and digital solutions from GEN Learning."];
  const publicPage = Boolean(pages[path] || /^\/(courses|services|projects)\/[^/]+$/.test(path));
  const canonical = `${site}${path}`;

  useEffect(() => {
    document.title = title;
    const tags = [
      ['meta[name="description"]', 'meta', 'name', 'description', 'content', description],
      ['meta[name="robots"]', 'meta', 'name', 'robots', 'content', publicPage ? 'index,follow' : 'noindex,nofollow'],
      ['link[rel="canonical"]', 'link', 'rel', 'canonical', 'href', canonical],
      ['meta[property="og:title"]', 'meta', 'property', 'og:title', 'content', title],
      ['meta[property="og:description"]', 'meta', 'property', 'og:description', 'content', description],
      ['meta[property="og:url"]', 'meta', 'property', 'og:url', 'content', canonical],
    ];
    for (const [selector, type, key, name, attribute, value] of tags) {
      const existing = [...document.head.querySelectorAll(selector)];
      const node = existing.shift() || document.createElement(type);
      existing.forEach(duplicate => duplicate.remove());
      node.setAttribute(key, name);
      node.setAttribute(attribute, value);
      if (!node.isConnected) document.head.appendChild(node);
    }
  }, [title, description, publicPage, canonical]);
  return null;
}