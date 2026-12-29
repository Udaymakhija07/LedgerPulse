"use client";

import React from "react";
import {
  Repeat,
  ShoppingBag,
  TrainFront,
  Utensils,
  Zap,
} from "lucide-react";
import { ExpenseCategory } from "@/lib/types";

interface CategoryIconProps {
  category: ExpenseCategory;
  size?: "sm" | "md";
  isDark?: boolean;
}

const CAT_ACCENTS: Record<
  ExpenseCategory,
  {
    lightBg: string;
    lightColor: string;
    darkBg: string;
    darkColor: string;
    hex: string;
  }
> = {
  Food: {
    lightBg: "rgba(224, 134, 72, 0.16)",
    lightColor: "#9A4A16",
    darkBg: "rgba(244, 162, 102, 0.18)",
    darkColor: "#F9C79B",
    hex: "#E59555",
  },
  Travel: {
    lightBg: "rgba(88, 128, 178, 0.15)",
    lightColor: "#2C4F7C",
    darkBg: "rgba(128, 176, 232, 0.18)",
    darkColor: "#B7D6FA",
    hex: "#6F97C8",
  },
  Utilities: {
    lightBg: "rgba(74, 138, 118, 0.16)",
    lightColor: "#1F5D4A",
    darkBg: "rgba(110, 198, 168, 0.18)",
    darkColor: "#A6E3CD",
    hex: "#58A88F",
  },
  Shopping: {
    lightBg: "rgba(148, 98, 152, 0.15)",
    lightColor: "#633668",
    darkBg: "rgba(202, 148, 208, 0.18)",
    darkColor: "#E4BEE8",
    hex: "#B07BB8",
  },
  Subscriptions: {
    lightBg: "rgba(196, 86, 102, 0.15)",
    lightColor: "#852B3A",
    darkBg: "rgba(242, 136, 150, 0.18)",
    darkColor: "#FBC0C9",
    hex: "#D66B7B",
  },
};

export { CAT_ACCENTS };

export default function CategoryIcon({
  category,
  size = "md",
  isDark = false,
}: CategoryIconProps) {
  const c = CAT_ACCENTS[category];
  const boxCls = size === "sm" ? "h-8 w-8 rounded-xl" : "h-10 w-10 rounded-2xl";
  const iconCls = size === "sm" ? "h-4 w-4" : "h-[18px] w-[18px]";

  const Icon =
    category === "Food"
      ? Utensils
      : category === "Travel"
        ? TrainFront
        : category === "Utilities"
          ? Zap
          : category === "Shopping"
            ? ShoppingBag
            : Repeat;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border border-black/[0.06] transition-colors ${boxCls}`}
      style={{
        backgroundColor: isDark ? c.darkBg : c.lightBg,
        color: isDark ? c.darkColor : c.lightColor,
      }}
      aria-hidden="true"
    >
      <Icon className={iconCls} strokeWidth={2} />
    </span>
  );
}
