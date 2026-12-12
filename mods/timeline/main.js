// @ts-check
// Minimalistic Session Timeline panel for Herdr.
// Shows what the focused grok/agy session is about and a clean vertical timeline
// of recent turns (prompts, actions, touched files, outcomes).

import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, appHome, checking, exec, focused, panes, run, theme } from "herdr";

function tintHex(hex, alpha) {
  if (!hex || !hex.startsWith("#") || hex.length < 7) return hex;
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, "0");
  return `${hex.slice(0, 7)}${a}`;
}

function formatTools(tools) {
  if (!tools) return "";
  const parts = [];
  if (tools.edit > 0) parts.push(`${tools.edit} edit${tools.edit === 1 ? "" : "s"}`);
  if (tools.cmd > 0) parts.push(`${tools.cmd} cmd${tools.cmd === 1 ? "" : "s"}`);
  if (tools.read > 0 && parts.length < 2) parts.push(`${tools.read} read${tools.read === 1 ? "" : "s"}`);
  return parts.join(" · ");
}

function shortModel(m) {
  if (!m) return "";
  return m
    .replace(/^grok-/, "grok ")
    .replace(/-build-/, " ")
    .replace(/^MODEL_/, "")
    .slice(0, 28);
}

export default class TimelinePanel extends View {
  init() {
    /** @type {Record<string, { key: string, data: any }>} */
    this.cache = {};
    /** @type {Set<string>} */
    this.loading = new Set();
    /** @type {Record<string, boolean>} */
    this.expanded = {};
  }

  targetAgent() {
    const f = focused();
    const list = agents();
    if (f?.terminal) {
      const exact = list.find((a) => a.address === f.terminal);
      if (exact) return exact;
    }
    if (f?.pane) {
      const byPane = list.find((a) => a.pane === f.pane);
      if (byPane) return byPane;
    }
    const activePane = panes().find((p) => p.focused && p.terminal);
    if (activePane) {
      const byActive = list.find((a) => a.address === activePane.terminal);
      if (byActive) return byActive;
    }
    return null;
  }

  load(agent, cx, force = false) {
    if (checking() || !agent) return;
    const key = `${agent.address}:${agent.status}:${agent.seq}`;
    if (!force && (this.cache[agent.address]?.key === key || this.loading.has(key))) return;
    this.loading.add(key);
    const script = `${appHome()}/mods/timeline/read-timeline`;
    cx.spawn(async (cx) => {
      try {
        const res = await exec("python3", [script, agent.address]);
        if (res.code === 0 && res.stdout) {
          const data = JSON.parse(res.stdout);
          if (!data.error) this.cache[agent.address] = { key, data };
        }
      } catch {}
      this.loading.delete(key);
      cx.notify();
    });
  }

  renderAgentGlyph(agent, t) {
    const p = agent?.program;
    if (!p?.icon) return div().size(12).rounded(3).bg(t.raised).flex_none();
    return p.tint
      ? svg(p.icon).size(13).flex_none().text_color(t.muted)
      : image(p.icon).size(13).flex_none();
  }

  renderTurn(turn, isFirst, isLast, agentAddr, t) {
    const expKey = `${agentAddr}:${turn.index}`;
    const isOpen = Boolean(this.expanded[expKey]);
    const toolText = formatTools(turn.tools);
    const dotColor = isFirst ? t.accent : t.dim;
    const promptText = isOpen && turn.prompt_full ? turn.prompt_full : turn.prompt;
    const outcomeText = isOpen && turn.outcome_full ? turn.outcome_full : turn.outcome;

    return h_flex()
      .id(`tl-turn-${expKey}`)
      .gap(10)
      .items_stretch()
      .child(
        // Left timeline rail + dot
        v_flex()
          .w(12)
          .flex_none()
          .items_center()
          .child(div().w(1).h(6).bg(isFirst ? "#00000000" : t.border))
          .child(
            div()
              .size(isFirst ? 7 : 5)
              .rounded(4)
              .flex_none()
              .bg(dotColor),
          )
          .child(div().w(1).flex_1().bg(isLast ? "#00000000" : t.border)),
      )
      .child(
        // Turn content card (minimal, borderless until hover)
        v_flex()
          .flex_1()
          .min_w(0)
          .mb(10)
          .px(9)
          .py(7)
          .gap(5)
          .rounded(7)
          .bg(isFirst ? tintHex(t.surface, 0.85) : "#00000000")
          .hover((s) => s.bg(t.hover))
          .cursor_pointer()
          .on_click((_e, cx) => {
            this.expanded[expKey] = !this.expanded[expKey];
            cx.notify();
          })
          .child(
            h_flex()
              .gap(6)
              .items_center()
              .child(
                div()
                  .text_size(10.5)
                  .font_medium()
                  .text_color(isFirst ? t.accent : t.dim)
                  .child(`#${turn.index}${turn.time ? ` · ${turn.time}` : ""}`),
              )
              .child(div().flex_1())
              .when(Boolean(toolText), (el) =>
                el.child(div().text_size(10.5).text_color(t.dim).child(toolText)),
              ),
          )
          .when(Boolean(promptText), (el) =>
            el.child(
              div()
                .text_size(12)
                .font_medium()
                .text_color(t.foreground)
                .child(promptText),
            ),
          )
          .when(Boolean(outcomeText), (el) =>
            el.child(
              div()
                .text_size(11.5)
                .text_color(t.muted)
                .child(outcomeText),
            ),
          )
          .when((turn.files?.length ?? 0) > 0, (el) =>
            el.child(
              h_flex()
                .pt(2)
                .gap(4)
                .flex_wrap()
                .children(
                  turn.files.slice(0, isOpen ? 5 : 3).map((file, idx) =>
                    div()
                      .id(`tl-file-${expKey}-${idx}`)
                      .px(5)
                      .py(1)
                      .rounded(4)
                      .bg(t.raised)
                      .text_size(10)
                      .text_color(t.dim)
                      .child(file),
                  ),
                ),
            ),
          ),
      );
  }

  renderEmpty(t) {
    const recent = [...agents()].sort((a, b) => b.seq - a.seq).slice(0, 6);
    return v_flex()
      .flex_1()
      .px(14)
      .py(20)
      .gap(12)
      .child(
        v_flex()
          .gap(3)
          .child(div().text_size(12.5).font_medium().text_color(t.muted).child("No agent focused"))
          .child(
            div()
              .text_size(11.5)
              .text_color(t.dim)
              .child("Select any grok or agy tab to inspect its session summary and turn timeline."),
          ),
      )
      .when(recent.length > 0, (el) =>
        el.child(
          v_flex()
            .pt(6)
            .gap(4)
            .child(div().text_size(10.5).font_semibold().text_color(t.dim).child("RECENT SESSIONS"))
            .children(
              recent.map((a) =>
                h_flex()
                  .id(`tl-pick-${a.address}`)
                  .px(8)
                  .py(6)
                  .gap(8)
                  .items_center()
                  .rounded(6)
                  .hover((s) => s.bg(t.hover))
                  .cursor_pointer()
                  .on_click(() => run("agent.focus", { terminal: a.address }))
                  .child(this.renderAgentGlyph(a, t))
                  .child(
                    v_flex()
                      .flex_1()
                      .min_w(0)
                      .child(
                        div()
                          .truncate()
                          .text_size(12)
                          .text_color(t.foreground)
                          .child(a.tab_name && !/^\d+$/.test(a.tab_name) ? a.tab_name : a.title || a.space_name),
                      )
                      .child(div().truncate().text_size(10.5).text_color(t.dim).child(a.space_name || "")),
                  )
                  .child(div().size(6).rounded(3).flex_none().bg(t[a.status] ?? t.dim)),
              ),
            ),
        ),
      );
  }

  render(cx) {
    const t = theme();
    const agent = this.targetAgent();
    if (agent) this.load(agent, cx);
    const data = agent ? this.cache[agent.address]?.data : null;
    const isBusy = agent ? this.loading.has(`${agent.address}:${agent.status}:${agent.seq}`) : false;
    const turns = data?.turns ?? [];

    const metaParts = [];
    if (data?.started_at) {
      metaParts.push(
        data.updated_at && data.updated_at !== data.started_at
          ? `${data.started_at} → ${data.updated_at}`
          : data.started_at,
      );
    }
    if (data?.turn_count > 0) metaParts.push(`${data.turn_count} turn${data.turn_count === 1 ? "" : "s"}`);
    if (data?.model) metaParts.push(shortModel(data.model));

    return v_flex()
      .id("timeline-root")
      .size_full()
      .bg(t.background)
      .child(
        // Clean 32px header
        h_flex()
          .h(32)
          .flex_none()
          .px(14)
          .gap(8)
          .items_center()
          .border_b_1()
          .border_color(t.border)
          .child(div().text_size(12).font_semibold().text_color(t.foreground).child("Timeline"))
          .when(Boolean(agent), (el) =>
            el.child(
              h_flex()
                .gap(5)
                .items_center()
                .child(this.renderAgentGlyph(agent, t))
                .child(div().size(6).rounded(3).bg(t[agent.status] ?? t.dim)),
            ),
          )
          .child(div().flex_1())
          .when(Boolean(agent), (el) =>
            el.child(
              div()
                .id("tl-refresh")
                .px(5)
                .py(2)
                .rounded(4)
                .text_size(12)
                .text_color(t.dim)
                .hover((s) => s.bg(t.hover).text_color(t.foreground))
                .cursor_pointer()
                .tooltip("Refresh timeline")
                .on_click((_e, cx) => this.load(agent, cx, true))
                .child("↻"),
            ),
          )
          .child(
            div()
              .id("tl-close")
              .px(5)
              .py(2)
              .rounded(4)
              .text_size(12)
              .text_color(t.dim)
              .hover((s) => s.bg(t.hover).text_color(t.foreground))
              .cursor_pointer()
              .tooltip("Hide Timeline (Ctrl+Shift+A)")
              .on_click(() => run("layout.hide", { id: "timeline" }))
              .child("×"),
          ),
      )
      .when(!agent, (el) => el.child(this.renderEmpty(t)))
      .when(Boolean(agent), (el) =>
        el.child(
          v_flex()
            .id("tl-scroll")
            .flex_1()
            .overflow_y_scrollbar()
            .px(14)
            .py(12)
            .gap(12)
            .child(
              // Session overview hero
              v_flex()
                .gap(4)
                .child(
                  div()
                    .text_size(13.5)
                    .font_semibold()
                    .text_color(t.foreground)
                    .child(data?.title || agent.title || agent.space_name || "Session"),
                )
                .when(metaParts.length > 0, (m) =>
                  m.child(div().text_size(11).text_color(t.dim).child(metaParts.join(" · "))),
                )
                .when(Boolean(data?.cwd), (m) =>
                  m.child(div().truncate().text_size(10.5).text_color(t.dim).child(data.cwd)),
                ),
            )
            .when(Boolean(data?.summary), (inner) =>
              inner.child(
                // Minimal left-bar summary callout
                h_flex()
                  .gap(10)
                  .px(10)
                  .py(8)
                  .rounded(7)
                  .bg(t.surface)
                  .child(div().w(2).rounded(1).flex_none().bg(t[agent.status] ?? t.accent))
                  .child(
                    v_flex()
                      .flex_1()
                      .min_w(0)
                      .gap(2)
                      .child(div().text_size(10).font_semibold().text_color(t.dim).child("LATEST"))
                      .child(div().text_size(12).text_color(t.foreground).child(data.summary)),
                  ),
              ),
            )
            .when(isBusy && !data, (inner) =>
              inner.child(
                h_flex()
                  .py(16)
                  .gap(8)
                  .items_center()
                  .child(svg("mods/workspace-chrome/spinner.svg").size(12).text_color(t.dim).spin(900))
                  .child(div().text_size(11.5).text_color(t.dim).child("Loading session history…")),
              ),
            )
            .when(turns.length > 0, (inner) =>
              inner.child(
                v_flex()
                  .pt(4)
                  .child(
                    div()
                      .pb(8)
                      .text_size(10)
                      .font_semibold()
                      .text_color(t.dim)
                      .child("TIMELINE"),
                  )
                  .children(
                    turns.map((turn, idx) =>
                      this.renderTurn(turn, idx === 0, idx === turns.length - 1, agent.address, t),
                    ),
                  ),
              ),
            )
            .when(!isBusy && Boolean(data) && turns.length === 0, (inner) =>
              inner.child(
                div()
                  .py(12)
                  .text_size(11.5)
                  .text_color(t.dim)
                  .child("No completed turns recorded yet."),
              ),
            ),
        ),
      );
  }
}
