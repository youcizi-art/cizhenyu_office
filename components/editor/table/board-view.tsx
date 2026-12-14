"use client";

import React, { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useExtracted } from "@/hooks/use-i18n";
import { cn } from "@/lib/utils";
import {
  SELECT_COLOR_CLASSES,
  resolveBoardColumn,
  type TableColumn,
  type TableRow,
} from "@/lib/table-document";

interface BoardViewProps {
  columns: TableColumn[];
  rows: TableRow[];
  boardColumnId?: string;
  readOnly?: boolean;
  onStatusChange: (rowId: string, statusId: string) => void;
  onOpenDetail: (rowId: string) => void;
}

function LaneDropZone({
  laneId,
  children,
}: {
  laneId: string;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `lane:${laneId}` });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex flex-1 flex-col gap-2 rounded-xl min-h-[80px]",
        isOver && "bg-primary/5 ring-1 ring-primary/30"
      )}
    >
      {children}
    </div>
  );
}

function BoardCard({
  row,
  title,
  date,
  readOnly,
  onOpen,
}: {
  row: TableRow;
  title: string;
  date?: string;
  readOnly?: boolean;
  onOpen: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: row.id, disabled: readOnly });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "rounded-xl border border-border bg-card p-3 shadow-xs",
        !readOnly && "cursor-grab active:cursor-grabbing"
      )}
      {...attributes}
      {...(readOnly ? {} : listeners)}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="text-sm font-medium text-foreground line-clamp-2">
        {title || "Untitled"}
      </div>
      {date ? (
        <div className="mt-2 text-[11px] text-muted-foreground">{date}</div>
      ) : null}
    </div>
  );
}

export function BoardView({
  columns,
  rows,
  boardColumnId,
  readOnly,
  onStatusChange,
  onOpenDetail,
}: BoardViewProps) {
  const t = useExtracted();
  const statusColumn = resolveBoardColumn(columns, boardColumnId);
  const titleColumn = columns[0];
  const dateColumn = columns.find((c) => c.type === "date");
  const [activeId, setActiveId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const lanes = statusColumn?.options || [];

  const rowsByStatus = useMemo(() => {
    const map = new Map<string, TableRow[]>();
    for (const lane of lanes) map.set(lane.id, []);
    const fallback = lanes[0]?.id;
    for (const row of rows) {
      const status =
        (statusColumn && row.cells[statusColumn.id]) || fallback || "";
      if (!map.has(status)) map.set(status, []);
      map.get(status)!.push(row);
    }
    return map;
  }, [lanes, rows, statusColumn]);

  const activeRow = activeId
    ? rows.find((r) => r.id === activeId) || null
    : null;

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    if (readOnly || !statusColumn) return;
    const { active, over } = event;
    if (!over) return;

    const rowId = String(active.id);
    const overId = String(over.id);

    let targetStatus = overId.startsWith("lane:")
      ? overId.slice(5)
      : undefined;

    if (!targetStatus) {
      const overRow = rows.find((r) => r.id === overId);
      if (overRow) {
        targetStatus = overRow.cells[statusColumn.id];
      }
    }

    if (!targetStatus) return;
    const current = rows.find((r) => r.id === rowId)?.cells[statusColumn.id];
    if (current === targetStatus) return;
    onStatusChange(rowId, targetStatus);
  };

  if (!statusColumn || lanes.length === 0) {
    return (
      <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
        {t({
          id: "BoardNeedsSelectColumn",
          message: "Add a Select column to use the board view.",
        })}
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="flex h-full gap-3 overflow-x-auto p-3">
        {lanes.map((lane) => {
          const laneRows = rowsByStatus.get(lane.id) || [];
          return (
            <div
              key={lane.id}
              className="flex w-72 shrink-0 flex-col rounded-2xl border border-border bg-muted/30"
            >
              <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5">
                <span
                  className={cn(
                    "inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold",
                    SELECT_COLOR_CLASSES[lane.color]
                  )}
                >
                  {lane.label}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {laneRows.length}
                </span>
              </div>

              <SortableContext
                id={`lane:${lane.id}`}
                items={laneRows.map((r) => r.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="flex flex-1 flex-col overflow-y-auto p-2 min-h-[120px]">
                  <LaneDropZone laneId={lane.id}>
                    {laneRows.map((row) => (
                      <BoardCard
                        key={row.id}
                        row={row}
                        title={
                          titleColumn
                            ? row.cells[titleColumn.id] || ""
                            : row.id
                        }
                        date={
                          dateColumn ? row.cells[dateColumn.id] : undefined
                        }
                        readOnly={readOnly}
                        onOpen={() => onOpenDetail(row.id)}
                      />
                    ))}
                  </LaneDropZone>
                </div>
              </SortableContext>
            </div>
          );
        })}
      </div>

      <DragOverlay>
        {activeRow ? (
          <div className="w-72 rounded-xl border border-border bg-card p-3 shadow-lg">
            <div className="text-sm font-medium">
              {titleColumn
                ? activeRow.cells[titleColumn.id] || "Untitled"
                : activeRow.id}
            </div>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
