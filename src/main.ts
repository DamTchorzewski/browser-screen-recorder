import { createPinia } from "pinia";
import { z } from "zod";
import { createApp } from "vue";
import App from "./App.vue";
import { router } from "./app/router";
import "./styles/main.css";

// No eval: Zod's fast path probes `Function("")`, which the CSP blocks and Firefox reports as an error.
z.config({ jitless: true });

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.mount("#app");
