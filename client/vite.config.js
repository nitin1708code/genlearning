import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const publicPages = { courses: "IT Courses", services: "Digital Services", projects: "Projects", about: "About Us", contact: "Contact Us", mentoring: "Online Mentoring", training: "Training", privacy: "Privacy Policy", terms: "Terms and Conditions" };
const routeHtml = () => ({
  name: "public-route-metadata",
  enforce: "post",
  generateBundle(_, bundle) {
    const home = bundle["index.html"];
    if (!home) return;
    for (const [path, label] of Object.entries(publicPages)) {
      const title = `${label} | GEN Learning`;
      const description = `Explore ${label.toLowerCase()} at GEN Learning.`;
      const source = String(home.source)
        .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
        .replace(/(<meta name="description" content=")[^"]*/, `$1${description}`)
        .replace(/(<meta property="og:title" content=")[^"]*/, `$1${title}`)
        .replace(/(<meta property="og:description" content=")[^"]*/, `$1${description}`)
        .replace(/(<link rel="canonical" href=")[^"]*/, `$1https://www.genlearning.in/${path}`)
        .replace(/(<meta property="og:url" content=")[^"]*/, `$1https://www.genlearning.in/${path}`);
      this.emitFile({ type: "asset", fileName: `${path}/index.html`, source });
    }
  },
});

export default defineConfig({
  plugins: [react(), routeHtml()],
  preview: {
    host: true,
    port: process.env.PORT || 4173,
    allowedHosts: true,
  },
});
