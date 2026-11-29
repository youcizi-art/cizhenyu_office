"use client";

import React, { useState, useEffect } from "react";
import { Folder, FolderOpen, ChevronRight, ChevronDown, Check } from "lucide-react";
import { useExtracted } from "@/hooks/use-i18n";
import { cn } from "@/lib/utils";
import { Category } from "@/lib/api";

interface CategoryTreeNode {
  category: Category;
  children: CategoryTreeNode[];
}

interface CategoryTreeSelectorProps {
  categories: Category[];
  selectedCatId: string | null;
  onSelect: (catId: string | null) => void;
  maxHeightClass?: string;
  className?: string;
}

/**
 * 树形层级分类选择组件
 * 适用于上传弹窗、移动弹窗等需要以目录层级关系展示和选择分类的场景
 */
export function CategoryTreeSelector({
  categories,
  selectedCatId,
  onSelect,
  maxHeightClass = "max-h-48",
  className = "",
}: CategoryTreeSelectorProps) {
  const t = useExtracted();
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});

  // 展开所有分类，保证层级直观清晰
  useEffect(() => {
    const initialExpanded: Record<string, boolean> = {};
    categories.forEach((c) => {
      initialExpanded[c.id] = true;
    });
    setExpandedCats(initialExpanded);
  }, [categories]);

  // 构建树形结构
  const categoryTree: CategoryTreeNode[] = React.useMemo(() => {
    const buildNodes = (parentId: string | null): CategoryTreeNode[] => {
      return categories
        .filter((c) => c.parentId === parentId)
        .sort((a, b) => {
          if (typeof a.order === "number" && typeof b.order === "number") {
            return a.order - b.order;
          }
          if (typeof a.order === "number") return -1;
          if (typeof b.order === "number") return 1;
          return a.createdAt - b.createdAt;
        })
        .map((cat) => ({
          category: cat,
          children: buildNodes(cat.id),
        }));
    };
    return buildNodes(null);
  }, [categories]);

  const handleToggleExpand = (catId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedCats((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const renderTreeItem = (node: CategoryTreeNode, depth = 0) => {
    const { category, children } = node;
    const isExpanded = !!expandedCats[category.id];
    const isSelected = selectedCatId === category.id;
    const hasChildren = children.length > 0;

    return (
      <div key={category.id} className="select-none">
        <div
          onClick={() => onSelect(category.id)}
          className={cn(
            "group flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs cursor-pointer transition-colors",
            isSelected
              ? "bg-primary/10 text-primary font-semibold ring-1 ring-primary/30"
              : "hover:bg-muted/70 text-foreground"
          )}
          style={{ paddingLeft: `${depth * 14 + 10}px` }}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => handleToggleExpand(category.id, e)}
                className="p-0.5 rounded hover:bg-muted text-muted-foreground shrink-0 cursor-pointer"
              >
                {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </button>
            ) : (
              <span className="w-3.5 shrink-0" />
            )}
            {isExpanded ? (
              <FolderOpen className="w-3.5 h-3.5 text-primary shrink-0" />
            ) : (
              <Folder className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            )}
            <span className="truncate">{category.name}</span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isSelected && <Check className="w-3.5 h-3.5 text-primary" />}
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="space-y-0.5">
            {children.map((child) => renderTreeItem(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={cn(
        "overflow-y-auto space-y-0.5 border border-border/70 rounded-xl p-1 bg-background/50",
        maxHeightClass,
        className
      )}
    >
      {/* 根目录 (未分类) */}
      <div
        onClick={() => onSelect(null)}
        className={cn(
          "group flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs cursor-pointer transition-colors",
          selectedCatId === null
            ? "bg-primary/10 text-primary font-semibold ring-1 ring-primary/30"
            : "hover:bg-muted/70 text-foreground"
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Folder className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          <span className="truncate">{t({ id: "UnclassifiedCategory", message: "Unclassified (Root)" })}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {selectedCatId === null && <Check className="w-3.5 h-3.5 text-primary" />}
        </div>
      </div>

      {/* 各级子分类 */}
      {categoryTree.map((node) => renderTreeItem(node, 0))}
    </div>
  );
}
