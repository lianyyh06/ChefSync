# ChefSync — Interactive Meal Preparation Optimizer & Kitchen Challenge

**ChefSync** is a 100% client-side interactive web application and game that turns multi-dish home cooking into a live **Resource-Constrained Project Scheduling Problem (RCPSP)** solved in real time by an in-browser **Genetic Algorithm**.

## Highlights

- **5-Step Guided Experience:** Chef Check-In → Interactive Kitchen Rules → Meal & Appliance Setup (+ Custom Meal Builder) → *Beat the Algorithm!* Manual Arena → Live Evolutionary Showdown & Kitchen Simulation.
- **Real In-Browser Genetic Algorithm:** Dual-part genome (precedence-feasible activity priority list + hot-dish timing offsets), Hartmann 1-Point Precedence-Preserving Crossover, Valid-Window Shift Mutation, Tournament Selection, Elitism, and Serial Schedule Generation Scheme (SSGS) decoding — benchmarked live against Sequential Cooking and equal-budget Random Search.
- **Live Animated Kitchen Floorplan:** Watch the Chef's active hands and passive appliances (rice cooker, sink thaw, oven, burners) execute in parallel minute by minute.
- **UN SDG 3 Alignment:** Supports **SDG 3: Good Health and Well-Being** (plus an SDG 12 energy/reheat-waste co-benefit) by cutting fresh home cooking time by 50–65% and removing the time barrier that drives reliance on ultra-processed delivery food.
- **Zero Backend Required:** Pure HTML, CSS, and JavaScript — works seamlessly on laptops, tablets, phones, and static hosts like GitHub Pages.

## Running Locally or on GitHub Pages

1. Open `index.html` directly in any modern browser, or
2. Push this folder to a public GitHub repository and enable **Settings → Pages → Deploy from branch (`main` / root)**.
