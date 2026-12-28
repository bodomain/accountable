import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  AlarmClock,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Move,
  Plus,
  Phone,
  Mail,
  NotebookPen,
  ArrowLeftRight,
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
  ResponsiveContainer,
} from "recharts";
import { DragDropContext, Draggable, Droppable } from "@hello-pangea/dnd";
import {
  api,
  closed,
  column,
  date,
  group,
  money,
  preview,
  read,
  stageColors,
  stages,
  totals,
  useCRM,
  type Row,
} from "./model";
import { source, Completion, CloseDate } from "./records";

function Summary({ rows }: { rows: Row[] }) {
  const open = totals(rows.filter((r) => !closed(r.stage)));
  const distribution = stages.slice(0, 4).map((s, i) => {
    const value = totals(column(rows, s)).value;
    const length = open.value ? (100 * value) / open.value : 0;
    return { s, value, length, color: stageColors[i] };
  });
  const slices = distribution.map((slice, index) => ({
    ...slice,
    offset: distribution
      .slice(0, index)
      .reduce((sum, item) => sum + item.length, 0),
  }));
  return (
    <section className="summary">
      <div className="metrics">
        <div>
          Open pipeline<b>{money(open.value)}</b>
        </div>
        <div>
          Expected revenue<b>{money(open.expected)}</b>
        </div>
      </div>
      <div className="distribution">
        <div className="ring">
          <svg viewBox="0 0 100 100" aria-label="Open pipeline by stage">
            <circle cx="50" cy="50" r="44" stroke="var(--ring-track)" />
            {slices.map(({ s, color, length, offset }) => (
              <Link
                key={s}
                to={"/pipeline#" + s}
                aria-label={"View " + s + " pipeline"}
              >
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  stroke={color}
                  pathLength="100"
                  strokeDasharray={length + " " + (100 - length)}
                  strokeDashoffset={-offset}
                />
              </Link>
            ))}
          </svg>
          <b>{open.count}</b>open deals
        </div>
        <div className="legend">
          {slices.map(({ s, value, color }) => (
            <Link key={s} to={"/pipeline#" + s}>
              <i style={{ background: color }} />
              {s}
              <b>{money(value)}</b>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
function Trend({ revenue }: { revenue: boolean }) {
  const { data } = useCRM();
  const months = Object.entries(data.dashboard.months).map(([m, v]) => ({
    month: new Date(m + "-01T12:00").toLocaleString("en-US", {
      month: "short",
    }),
    m,
    y: revenue ? v.value : v.count,
  }));
  const Chart = revenue ? AreaChart : BarChart;
  const title = revenue ? "Revenue won" : "Deals won";
  return (
    <section>
      <div className="row">
        <h2>{title}</h2>
        <small>Last 12 months</small>
      </div>
      <div
        className="chart"
        role="group"
        aria-label={months
          .map((m) => m.m + " " + (revenue ? money(m.y) : m.y))
          .join(", ")}
      >
        <ResponsiveContainer width="100%" height="100%">
          <Chart data={months} margin={{ top: 8, right: 14 }}>
            <CartesianGrid
              vertical={false}
              stroke="var(--chart-grid)"
              strokeDasharray="2 4"
            />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              tick={{ fill: "var(--chart-axis)" }}
            />
            <YAxis
              width={62}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              tick={{ fill: "var(--chart-axis)" }}
              tickFormatter={(v) =>
                revenue
                  ? "$" + (v >= 100000 ? v / 100000 + "k" : v / 100)
                  : String(v)
              }
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "var(--chart-tooltip-background)",
                borderColor: "var(--chart-tooltip-border)",
                color: "var(--page-text)",
              }}
              itemStyle={{
                color: revenue
                  ? "var(--chart-revenue-label)"
                  : "var(--chart-deals-label)",
              }}
              cursor={{
                stroke: "var(--chart-cursor)",
                fill: "var(--chart-cursor)",
              }}
              formatter={(v) => [revenue ? money(Number(v)) : String(v), title]}
            />
            {revenue ? (
              <Area
                dataKey="y"
                stroke={stageColors[0]}
                strokeWidth={2.5}
                fill={stageColors[0]}
                fillOpacity={0.13}
                dot={{
                  fill: "var(--panel-background)",
                  stroke: "var(--chart-dot-border)",
                  strokeWidth: 1.5,
                  r: 3,
                }}
                activeDot={{ stroke: "var(--panel-background)" }}
                isAnimationActive={false}
              />
            ) : (
              <Bar
                dataKey="y"
                fill={stageColors[1]}
                maxBarSize={18}
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
            )}
          </Chart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
export function Dashboard() {
  const { data, edit } = useCRM();
  const { today, followups, funnel, recent } = data.dashboard;
  return (
    <>
      <div className="top">
        <section>
          <div className="row">
            <h2>Follow-ups</h2>
            <small>Next 7 days</small>
          </div>
          <div className="groups">
            {["Overdue", "Today", "Upcoming"].map((name, i) => {
              const items = followups.filter(
                (a) => group(a.due, today) === name,
              );
              return (
                <div key={name}>
                  <h3>
                    {!i ? <AlarmClock className="alert" /> : <CalendarDays />}
                    {name} <em>{items.length}</em>
                  </h3>
                  <div className="tasks">
                    {!items.length && <small>No follow-ups here.</small>}
                    {items.map((a) => (
                      <div key={a.id} className="task">
                        <Completion a={a} />
                        <div>
                          <strong>{a.description}</strong>
                          {source(a, data)}
                        </div>
                        <small>{date(a.due)}</small>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        <Summary rows={data.deals} />
      </div>
      <div className="grid">
        <Trend revenue />
        <Trend revenue={false} />
        <section>
          <div className="row">
            <h2>Sales funnel</h2>
            <small>All time</small>
          </div>
          {stages.map((s, i) => (
            <div className="funnel" key={s}>
              {s}
              <div>
                <div
                  style={{
                    background: stageColors[i],
                    width:
                      (100 * funnel[s]) /
                        Math.max(1, ...Object.values(funnel)) +
                      "%",
                  }}
                />
              </div>
              <b>{money(funnel[s])}</b>
            </div>
          ))}
        </section>
        <section>
          <h2>Recent activity</h2>
          <div className="recent">
            {!recent.length && (
              <button onClick={() => edit("deals")}>Create deal</button>
            )}
            {recent.map((a) => {
              const Icon =
                { Note: NotebookPen, Email: Mail, Call: Phone }[a.kind] ||
                ArrowLeftRight;
              return (
                <div className="task" key={a.kind + a.id}>
                  <Icon />
                  <div>
                    {source(a, data)}
                    <div>{a.description}</div>
                  </div>
                  <small>
                    {new Date(a.occurred).toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </small>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}
type Target = { id: number; stage: string; index: number };
export function Board() {
  const { data, edit, refresh, notify } = useCRM();
  const [draft, setDraft] = useState<Row[]>(),
    [failed, setFailed] = useState<Target>(),
    [moving, setMoving] = useState<Target>();
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const { hash } = useLocation();
  useEffect(() => {
    if (hash)
      document
        .getElementById(hash.slice(1))
        ?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [hash]);
  const movingId = moving?.id;
  useEffect(() => {
    if (movingId !== undefined)
      document.querySelector<HTMLSelectElement>(".move select")?.focus();
  }, [movingId]);
  const rows = draft || data.deals;
  async function move(target: Target, retry = false) {
    const { stage, index, id } = target;
    setMoving(undefined);
    try {
      const saved = retry ? await read("deals") : data.deals;
      if (!saved.some((d) => d.id === id)) throw Error();
      if (column(saved, stage)[index]?.id !== id) {
        setDraft(preview(saved, id, stage, index, data.dashboard.today));
        await api("deals/" + id + "/move", "POST", { stage, index });
      }
      await refresh();
      setFailed(undefined);
      notify("Deal moved");
    } catch {
      setFailed(target);
      window.scrollTo(0, 0);
    } finally {
      setDraft(undefined);
    }
  }
  return (
    <>
      <Summary rows={rows} />
      {failed && (
        <p role="alert">
          Move failed. Previous order restored.{" "}
          <button onClick={() => move(failed, true)}>Retry</button>{" "}
          <button onClick={() => setFailed(undefined)}>Dismiss</button>
        </p>
      )}
      {moving && (
        <div className="actions move">
          Move deal
          <select
            aria-label="Destination"
            value={moving.stage}
            onChange={(e) =>
              setMoving({ ...moving, stage: e.target.value, index: 0 })
            }
          >
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            aria-label="Position"
            value={moving.index}
            onChange={(e) =>
              setMoving({ ...moving, index: Number(e.target.value) })
            }
          >
            {Array.from(
              {
                length:
                  column(rows, moving.stage).filter((r) => r.id !== moving.id)
                    .length + 1,
              },
              (_, i) => (
                <option key={i} value={i}>
                  Position {i + 1}
                </option>
              ),
            )}
          </select>
          <button className="primary" onClick={() => move(moving)}>
            Move here
          </button>
          <button onClick={() => setMoving(undefined)}>Cancel</button>
        </div>
      )}
      <DragDropContext
        onDragEnd={({ destination, draggableId }) => {
          if (destination)
            move({
              id: Number(draggableId),
              stage: destination.droppableId,
              index: destination.index,
            });
        }}
      >
        <div className="board">
          {stages.map((stage, i) => {
            const cards = column(rows, stage),
              stats = totals(cards),
              hidden = collapsed.includes(stage),
              Toggle = hidden ? ChevronUp : ChevronDown;
            return (
              <div key={stage} id={stage} className="lane">
                <div className="lanehead">
                  <h3>
                    <i style={{ background: stageColors[i] }} />
                    {stage}
                    <em>{cards.length}</em>
                    {closed(stage) && (
                      <button
                        aria-label={"Toggle " + stage}
                        onClick={() =>
                          setCollapsed(
                            hidden
                              ? collapsed.filter((s) => stage !== s)
                              : [...collapsed, stage],
                          )
                        }
                      >
                        <Toggle />
                      </button>
                    )}
                    <button
                      aria-label={"Add in " + stage}
                      onClick={() => edit("deals", { stage })}
                    >
                      <Plus />
                    </button>
                  </h3>
                  <b>{money(stats.value)}</b>
                  <small>Expected {money(stats.expected)}</small>
                </div>
                {!hidden && (
                  <Droppable droppableId={stage}>
                    {(provided, snapshot) => (
                      <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className={
                          snapshot.isDraggingOver ? "drop active" : "drop"
                        }
                      >
                        {cards.map((r, j) => (
                          <Draggable
                            key={r.id}
                            draggableId={String(r.id)}
                            index={j}
                            isDragDisabled={!!draft || !!moving || !!failed}
                          >
                            {(provided) => (
                              <div
                                className="card"
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                {...provided.dragHandleProps}
                              >
                                <button
                                  title="Move"
                                  aria-label={"Move " + r.name}
                                  onClick={() =>
                                    setMoving({ id: r.id, stage, index: j })
                                  }
                                >
                                  <Move />
                                </button>
                                <Link to={"/deals/" + r.id}>{r.name}</Link>
                                <div>
                                  {
                                    data.organizations.find(
                                      (o) => o.id === r.organization_id,
                                    )?.name
                                  }
                                </div>
                                <div className="row">
                                  <b>{money(r.value)}</b>
                                  <em>{r.probability}%</em>
                                </div>
                                <div className="track">
                                  <div
                                    style={{
                                      width: r.probability + "%",
                                      background: stageColors[i],
                                    }}
                                  />
                                </div>
                                <CloseDate row={r} />
                              </div>
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                        {!cards.length && (
                          <button onClick={() => edit("deals", { stage })}>
                            Create deal
                          </button>
                        )}
                      </div>
                    )}
                  </Droppable>
                )}
              </div>
            );
          })}
        </div>
      </DragDropContext>
    </>
  );
}
