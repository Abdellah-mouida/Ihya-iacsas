"use client";

import { LazyMotion, m } from "framer-motion";

const loadMotionFeatures = () => import("framer-motion").then((mod) => mod.domMax);

export function ActiveNavPill() {
  return (
    <LazyMotion features={loadMotionFeatures}>
      <m.span
        layoutId="active-nav-pill"
        className="absolute inset-0 rounded-full bg-primary shadow-sm"
        transition={{
          type: "spring",
          stiffness: 380,
          damping: 30,
        }}
        style={{ willChange: "transform" }}
      />
    </LazyMotion>
  );
}
