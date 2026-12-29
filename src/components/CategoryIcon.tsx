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
import { CATEGORY_META } from "@/lib/data";

interface CategoryIconProps {
  category: ExpenseCategory;
  size?: "sm" | "md";
}

export default function CategoryIcon({
  category,
  size = "md",
}: CategoryIconProps) {
  const meta = CATEGORY_META[category];
  const boxCls = size === "sm" ? "h-8 w-8 rounded-xl" : "h-10 w-10 rounded-[14px]";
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
      className={`inline-flex shrink-0 items-center justify-center border ${boxCls} ${meta.bg} ${meta.color} ${meta.border}`}
      aria-hidden="true"
    >
      <Icon className={iconCls} strokeWidth={2} />
    </span>
  );
}
