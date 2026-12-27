import { mount } from "svelte";
import "./app.css";

const target = document.getElementById("app");
// The notch panel is a second window that loads the same bundle with
// `#notch`; each window only downloads and parses the code it draws.
if (target) {
  const view = location.hash === "#notch" ? import("./lib/Notch.svelte") : import("./App.svelte");
  void view.then(({ default: component }) => mount(component, { target }));
}
