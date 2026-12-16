/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx}", "./components/**/*.{js,jsx}", "./lib/**/*.js"],
  theme: {
    extend: {
      colors: {
        bg: "#fbf9f5", bg2: "#f2ece4", card: "#ffffff", bd: "#e5ddd3",
        tx: "#191614", tx2: "#6e6862", hi: "#f59e0b",
        mo: "#fde68a", af: "#e0e7ff", ev: "#d1fae5",
        br: "#3d6473", df: "#c2410c", ebg: "#fef3c7", efg: "#92400e", ok: "#166534", fd: "#8a7f75", // df/efg/ok darkened for 4.5:1 text contrast; fd = form-field border (3:1 on white)
      },
      fontFamily: { sans: ["var(--font-jakarta)", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
