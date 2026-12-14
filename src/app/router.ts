import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router";

/** Every page, with the document title it sets. Shared with the e2e route list. */
export const routes: RouteRecordRaw[] = [
  {
    path: "/",
    name: "projects",
    component: () => import("./routes/ProjectsPage.vue"),
    meta: { title: "Projects" },
  },
  {
    path: "/projects/:id",
    name: "project",
    component: () => import("./routes/ProjectPage.vue"),
    props: true,
    meta: { title: "Project" },
  },
  {
    path: "/record",
    name: "record",
    component: () => import("./routes/RecordPage.vue"),
    meta: { title: "Record" },
  },
  {
    path: "/presets",
    name: "presets",
    component: () => import("./routes/PresetsPage.vue"),
    meta: { title: "Presets" },
  },
  {
    path: "/privacy",
    name: "privacy",
    component: () => import("./routes/PrivacyPage.vue"),
    meta: { title: "Privacy" },
  },
  {
    path: "/:pathMatch(.*)*",
    name: "not-found",
    component: () => import("./routes/NotFoundPage.vue"),
    meta: { title: "Page not found" },
  },
];

export const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.afterEach((to) => {
  window.scrollTo({ top: 0 });
  const title = typeof to.meta.title === "string" ? to.meta.title : undefined;
  document.title = title ? `${title} – FrameCraft` : "FrameCraft";
});
