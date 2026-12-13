const reduce = matchMedia("(prefers-reduced-motion: reduce)");
if (!reduce.matches && "IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.remove("wait");
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px 40px" },
  );
  document.querySelectorAll(".reveal").forEach((item) => {
    item.classList.add("ready", "wait");
    observer.observe(item);
  });
  const phone = document.querySelector(".device");
  if (phone) {
    let pending = false;
    addEventListener(
      "scroll",
      () => {
        if (pending || reduce.matches) return;
        pending = true;
        requestAnimationFrame(() => {
          phone.style.setProperty("--drift", -Math.min(scrollY * 0.085, 62) + "px");
          pending = false;
        });
      },
      { passive: true },
    );
  }
}

const languages = document.querySelector(".languages");
document.addEventListener("click", (event) => {
  if (!languages.contains(event.target)) languages.open = false;
});
document.addEventListener("keydown", (event) => {
  if (languages.open && event.key === "Escape") {
    languages.open = false;
    languages.querySelector("summary").focus();
  }
});
