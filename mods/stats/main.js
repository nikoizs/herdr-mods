// @ts-check
// Colorful, minimalistic, zero-scroll Stats & Quota Dashboard overlay for Herdr.
// Tracks Commits, PRs, Review agents, Plans, Tokens/Calls, Models, and Quotas
// across your configured project folders (Today / This week / Total).

import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { appHome, checking, closeOverlay, exec, props, theme } from "herdr";

function tintHex(hex, alpha) {
  if (!hex || !hex.startsWith("#") || hex.length < 7) return hex;
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, "0");
  return `${hex.slice(0, 7)}${a}`;
}

function fmtTokens(n) {
  if (!n || n <= 0) return "0";
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)}k`;
  return String(n);
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString("en-US");
}

const PERIODS = [
  { key: "today", label: "Today", hint: "1" },
  { key: "week", label: "This week", hint: "2" },
  { key: "total", label: "Total", hint: "3" },
];

export default class StatsDashboard extends View {
  init(_props, cx) {
    /** @type {"today" | "week" | "total"} */
    this.period = "week";
    /** @type {any} */
    this.data = null;
    this.loading = false;
    this.handle = cx.focus_handle();

    if (checking()) return;
    this.handle.focus();
    this.loadCachedThenRefresh(cx);
  }

  loadCachedThenRefresh(cx) {
    const cachePath = `${appHome()}/data/stats/cache.json`;
    cx.spawn(async (cx) => {
      try {
        const res = await exec("cat", [cachePath]);
        if (res.code === 0 && res.stdout) {
          this.data = JSON.parse(res.stdout);
          cx.notify();
        }
      } catch {}
      this.fetchFresh(cx, false);
    });
  }

  fetchFresh(cx, force = false) {
    if (checking() || this.loading) return;
    this.loading = true;
    cx.notify();
    const script = `${appHome()}/mods/stats/collect-stats`;
    const argv = force ? [script, "--refresh"] : [script];
    cx.spawn(async (cx) => {
      try {
        const res = await exec("python3", argv);
        if (res.code === 0 && res.stdout) {
          this.data = JSON.parse(res.stdout);
        }
      } catch {}
      this.loading = false;
      cx.notify();
    });
  }

  close() {
    const ov = props()?.overlay;
    if (ov) closeOverlay(ov);
  }

  kpiCard(label, value, sub, color, t) {
    return v_flex()
      .flex_1()
      .min_w(0)
      .px(11)
      .py(8)
      .gap(2)
      .rounded(8)
      .bg(tintHex(color, 0.11))
      .border_1()
      .border_color(tintHex(color, 0.28))
      .child(
        h_flex()
          .gap(5)
          .items_center()
          .child(div().size(5).rounded(3).bg(color))
          .child(div().text_size(9.5).font_semibold().text_color(color).child(label)),
      )
      .child(div().text_size(21).font_semibold().text_color(t.foreground).child(fmtNum(value)))
      .child(div().truncate().text_size(10.5).text_color(t.muted).child(sub));
  }

  quotaColor(pct, t) {
    if (pct === null || pct === undefined) return t.dim;
    if (pct > 40) return t.ansi2 ?? t.done;
    if (pct >= 15) return t.ansi3 ?? t.working;
    return t.ansi1 ?? t.blocked;
  }

  modelColor(name, t) {
    const n = (name || "").toLowerCase();
    if (n.includes("grok")) return t.ansi6 ?? t.accent;
    if (n.includes("gemini")) return t.ansi4 ?? t.accent;
    if (n.includes("claude")) return t.ansi5 ?? t.accent;
    return t.ansi3 ?? t.working;
  }

  renderQuotaCard(quotas, grokQuota, t) {
    const grokLimits = grokQuota?.limits ?? [];
    const items = [
      ...(quotas?.length ? quotas.filter((q) => q.pct !== null || q.label.includes("Weekly")) : []),
      ...grokLimits,
    ];
    const grokPlan = grokQuota?.plan || "Grok";
    return v_flex()
      .flex_1()
      .min_w(0)
      .px(11)
      .py(9)
      .gap(5)
      .rounded(8)
      .bg(t.surface)
      .border_1()
      .border_color(t.border)
      .child(
        h_flex()
          .items_center()
          .justify_between()
          .child(div().text_size(9.5).font_semibold().text_color(t.ansi4 ?? t.accent).child("QUOTAS & PLANS"))
          .child(
            div()
              .px(5)
              .py(1)
              .rounded(4)
              .bg(tintHex(t.ansi6 ?? t.accent, 0.16))
              .text_size(9.5)
              .font_medium()
              .text_color(t.ansi6 ?? t.accent)
              .child(grokPlan),
          ),
      )
      .when(items.length === 0, (el) =>
        el.child(div().text_size(11).text_color(t.dim).child("Fetching quota…")),
      )
      .children(
        items.map((q, idx) => {
          const c = this.quotaColor(q.pct, t);
          const barW = q.pct === null ? 0 : Math.max(q.pct > 0 ? 4 : 0, Math.round((q.pct / 100) * 145));
          return h_flex()
            .id(`st-q-${idx}`)
            .gap(8)
            .items_center()
            .child(div().w(122).flex_none().truncate().text_size(11).text_color(t.muted).child(q.label))
            .child(
              h_flex()
                .w(145)
                .h(5)
                .flex_none()
                .rounded(3)
                .bg(t.raised)
                .overflow_hidden()
                .when(barW > 0, (bar) => bar.child(div().w(barW).h(5).rounded(3).bg(c))),
            )
            .child(
              div()
                .w(34)
                .flex_none()
                .text_size(11)
                .font_semibold()
                .text_color(c)
                .child(q.status),
            )
            .when(Boolean(q.reset), (el) =>
              el.child(div().flex_1().truncate().text_size(10).text_color(t.dim).child(`↻ ${q.reset}`)),
            );
        }),
      );
  }

  renderUsageCard(all, t) {
    const grokColor = t.ansi6 ?? t.accent;
    const agyColor = t.ansi5 ?? t.accent;
    const totalTok = (all.tokens_grok || 0) + (all.tokens_agy || 0);
    const grokPct = totalTok > 0 ? Math.round(((all.tokens_grok || 0) / totalTok) * 100) : 50;
    const agyPct = 100 - grokPct;
    const barTotal = 326;
    const grokW = totalTok > 0 ? Math.max(4, Math.round((grokPct / 100) * barTotal)) : 0;
    const agyW = totalTok > 0 ? Math.max(0, barTotal - grokW) : 0;
    const periodLabel = PERIODS.find((p) => p.key === this.period)?.label ?? "";

    return v_flex()
      .w(356)
      .flex_none()
      .px(11)
      .py(9)
      .gap(6)
      .rounded(8)
      .bg(t.surface)
      .border_1()
      .border_color(t.border)
      .child(
        h_flex()
          .items_center()
          .justify_between()
          .child(div().text_size(9.5).font_semibold().text_color(grokColor).child(`USAGE · ${periodLabel.toUpperCase()}`))
          .child(div().text_size(10).text_color(t.dim).child(`${fmtTokens(totalTok)} tok`)),
      )
      .child(
        h_flex()
          .items_center()
          .justify_between()
          .child(
            h_flex()
              .gap(6)
              .items_center()
              .child(div().size(6).rounded(3).bg(grokColor))
              .child(div().text_size(11.5).font_medium().text_color(t.foreground).child("Grok")),
          )
          .child(
            div()
              .text_size(11)
              .text_color(t.muted)
              .child(`${fmtTokens(all.tokens_grok)} tok · ${fmtNum(all.calls_grok)} calls`),
          ),
      )
      .child(
        h_flex()
          .items_center()
          .justify_between()
          .child(
            h_flex()
              .gap(6)
              .items_center()
              .child(div().size(6).rounded(3).bg(agyColor))
              .child(div().text_size(11.5).font_medium().text_color(t.foreground).child("Antigravity")),
          )
          .child(
            div()
              .text_size(11)
              .text_color(t.muted)
              .child(`${fmtTokens(all.tokens_agy)} tok · ${fmtNum(all.calls_agy)} calls`),
          ),
      )
      .child(
        v_flex()
          .pt(2)
          .gap(3)
          .child(
            h_flex()
              .w(barTotal)
              .h(5)
              .rounded(3)
              .bg(t.raised)
              .overflow_hidden()
              .when(grokW > 0, (el) => el.child(div().w(grokW).h(5).bg(grokColor)))
              .when(agyW > 0, (el) => el.child(div().w(agyW).h(5).bg(agyColor))),
          )
          .child(
            h_flex()
              .justify_between()
              .child(div().text_size(9.5).text_color(grokColor).child(`${grokPct}% Grok`))
              .child(div().text_size(9.5).text_color(agyColor).child(`${agyPct}% Agy`)),
          ),
      );
  }

  renderProjectsCard(projMeta, projData, t) {
    const scores = projMeta.map((p) => {
      const d = projData[p.id] ?? {};
      return (d.commits || 0) + (d.prs_total || 0) * 2 + (d.reviews_grok || 0) + (d.reviews_agy || 0) + (d.plans_grok || 0) + (d.plans_agy || 0);
    });
    const maxScore = Math.max(1, ...scores);

    return v_flex()
      .flex_1()
      .min_w(0)
      .px(11)
      .py(9)
      .gap(7)
      .rounded(8)
      .bg(t.surface)
      .border_1()
      .border_color(t.border)
      .child(div().text_size(9.5).font_semibold().text_color(t.muted).child("PROJECTS"))
      .children(
        projMeta.map((p, idx) => {
          const d = projData[p.id] ?? {};
          const col = t[p.color] ?? t.accent;
          const revs = (d.reviews_grok || 0) + (d.reviews_agy || 0);
          const plans = (d.plans_grok || 0) + (d.plans_agy || 0);
          const barW = scores[idx] > 0 ? Math.max(8, Math.round((scores[idx] / maxScore) * 280)) : 0;

          const chip = (txt, c) =>
            div()
              .px(5)
              .py(1)
              .rounded(4)
              .bg(tintHex(c, 0.16))
              .text_size(10)
              .font_medium()
              .text_color(c)
              .child(txt);

          return v_flex()
            .id(`st-proj-${p.id}`)
            .gap(4)
            .child(
              h_flex()
                .gap(6)
                .items_center()
                .child(div().size(6).rounded(3).bg(col))
                .child(div().text_size(12).font_semibold().text_color(t.foreground).child(p.name))
                .child(div().flex_1())
                .child(chip(`${d.commits || 0}c`, t.ansi6 ?? t.accent))
                .child(chip(`${d.prs_total || 0}pr`, t.ansi5 ?? t.accent))
                .child(chip(`${revs}rev`, t.ansi2 ?? t.done))
                .child(chip(`${plans}pl`, t.ansi3 ?? t.working)),
            )
            .child(
              h_flex()
                .gap(10)
                .items_center()
                .child(
                  h_flex()
                    .w(280)
                    .h(4)
                    .flex_none()
                    .rounded(2)
                    .bg(t.raised)
                    .overflow_hidden()
                    .when(barW > 0, (el) => el.child(div().w(barW).h(4).rounded(2).bg(col))),
                )
                .child(
                  div()
                    .text_size(10)
                    .text_color(t.dim)
                    .child(`grok ${d.sessions_grok || 0} · agy ${d.sessions_agy || 0}`),
                ),
            );
        }),
      );
  }

  renderDailyCard(daily, t) {
    const commitColor = t.ansi6 ?? t.accent;
    const sessColor = t.ansi5 ?? t.accent;
    const maxVal = Math.max(1, ...daily.map((d) => (d.commits || 0) + (d.sessions || 0)));
    const maxH = 62;

    return v_flex()
      .w(275)
      .flex_none()
      .px(11)
      .py(9)
      .gap(6)
      .rounded(8)
      .bg(t.surface)
      .border_1()
      .border_color(t.border)
      .child(
        h_flex()
          .items_center()
          .justify_between()
          .child(div().text_size(9.5).font_semibold().text_color(t.muted).child("LAST 7 DAYS"))
          .child(
            h_flex()
              .gap(8)
              .items_center()
              .child(
                h_flex()
                  .gap(3)
                  .items_center()
                  .child(div().size(5).rounded(3).bg(commitColor))
                  .child(div().text_size(9.5).text_color(t.dim).child("commits")),
              )
              .child(
                h_flex()
                  .gap(3)
                  .items_center()
                  .child(div().size(5).rounded(3).bg(sessColor))
                  .child(div().text_size(9.5).text_color(t.dim).child("agents")),
              ),
          ),
      )
      .child(
        h_flex()
          .flex_1()
          .items_end()
          .justify_between()
          .px(4)
          .pt(4)
          .children(
            daily.map((d) => {
              const total = (d.commits || 0) + (d.sessions || 0);
              const totalH = total > 0 ? Math.max(6, Math.round((total / maxVal) * maxH)) : 3;
              const cH = total > 0 ? Math.round(((d.commits || 0) / total) * totalH) : 0;
              const sH = total > 0 ? Math.max(0, totalH - cH) : 0;
              return v_flex()
                .id(`st-day-${d.date}`)
                .w(26)
                .items_center()
                .gap(3)
                .tooltip(`${d.date}: ${d.commits} commits, ${d.sessions} agent sessions`)
                .child(
                  v_flex()
                    .w(14)
                    .h(maxH)
                    .justify_end()
                    .child(
                      v_flex()
                        .w(14)
                        .rounded(3)
                        .overflow_hidden()
                        .when(total === 0, (el) => el.h(3).bg(t.raised))
                        .when(sH > 0, (el) => el.child(div().w(14).h(sH).bg(sessColor)))
                        .when(cH > 0, (el) => el.child(div().w(14).h(cH).bg(commitColor))),
                    ),
                )
                .child(
                  div()
                    .text_size(9.5)
                    .font_semibold()
                    .text_color(d.is_today ? t.accent : t.dim)
                    .child(d.label),
                );
            }),
          ),
      );
  }

  renderModelsCard(models, t) {
    const list = (models ?? []).slice(0, 5);
    const maxTok = Math.max(1, ...list.map((m) => m.tokens || 0));
    const totalTok = Math.max(1, list.reduce((acc, m) => acc + (m.tokens || 0), 0));

    return v_flex()
      .flex_1()
      .min_w(0)
      .px(11)
      .py(9)
      .gap(6)
      .rounded(8)
      .bg(t.surface)
      .border_1()
      .border_color(t.border)
      .child(
        h_flex()
          .items_center()
          .justify_between()
          .child(div().text_size(9.5).font_semibold().text_color(t.ansi6 ?? t.accent).child("MODELS"))
          .child(div().text_size(9.5).text_color(t.dim).child(`${list.length} active`)),
      )
      .when(list.length === 0, (el) =>
        el.child(div().text_size(11).text_color(t.dim).child("No model usage in this timeframe.")),
      )
      .children(
        list.map((m, idx) => {
          const c = this.modelColor(m.model, t);
          const pct = Math.round(((m.tokens || 0) / totalTok) * 100);
          const barW = m.tokens > 0 ? Math.max(5, Math.round((m.tokens / maxTok) * 90)) : 0;
          return h_flex()
            .id(`st-mod-${idx}`)
            .gap(7)
            .items_center()
            .child(div().size(6).rounded(3).flex_none().bg(c))
            .child(div().w(150).flex_none().truncate().text_size(11).font_medium().text_color(t.foreground).child(m.model))
            .child(
              h_flex()
                .w(90)
                .h(5)
                .flex_none()
                .rounded(3)
                .bg(t.raised)
                .overflow_hidden()
                .when(barW > 0, (bar) => bar.child(div().w(barW).h(5).rounded(3).bg(c))),
            )
            .child(
              div()
                .px(4)
                .py(1)
                .rounded(4)
                .flex_none()
                .bg(tintHex(c, 0.16))
                .text_size(9.5)
                .font_semibold()
                .text_color(c)
                .child(`${pct}%`),
            )
            .child(div().flex_1())
            .child(div().flex_none().text_size(10.5).text_color(t.muted).child(fmtTokens(m.tokens)));
        }),
      );
  }

  renderRecentPrs(prs, projColors, t) {
    const stateTone = (st) => {
      if (st === "merged") return t.ansi5 ?? t.done;
      if (st === "open") return t.ansi2 ?? t.done;
      if (st === "draft") return t.ansi3 ?? t.working;
      return t.ansi1 ?? t.dim;
    };

    return v_flex()
      .flex_1()
      .min_w(0)
      .px(11)
      .py(9)
      .gap(4)
      .rounded(8)
      .bg(t.surface)
      .border_1()
      .border_color(t.border)
      .child(div().pb(2).text_size(9.5).font_semibold().text_color(t.muted).child("RECENT PRS"))
      .when(!prs?.length, (el) => el.child(div().text_size(11).text_color(t.dim).child("No recent PRs found.")))
      .children(
        (prs ?? []).slice(0, 5).map((pr, idx) => {
          const stCol = stateTone(pr.state);
          const pCol = projColors[pr.project] ?? t.dim;
          return h_flex()
            .id(`st-pr-${idx}`)
            .px(5)
            .py(3)
            .gap(6)
            .items_center()
            .rounded(5)
            .hover((s) => s.bg(t.hover))
            .cursor_pointer()
            .on_click(() => {
              if (pr.url) {
                exec("sh", ["-c", 'if command -v open >/dev/null 2>&1; then open "$1"; else xdg-open "$1"; fi', "sh", pr.url]).catch(() => {});
              }
            })
            .child(div().size(5).rounded(3).flex_none().bg(stCol))
            .child(div().w(34).flex_none().text_size(11).font_semibold().text_color(t.muted).child(`#${pr.number}`))
            .child(
              div()
                .px(4)
                .py(1)
                .rounded(4)
                .flex_none()
                .bg(tintHex(pCol, 0.16))
                .text_size(9.5)
                .font_medium()
                .text_color(pCol)
                .child(pr.project),
            )
            .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.foreground).child(pr.title))
            .child(
              div()
                .px(5)
                .py(1)
                .rounded(4)
                .flex_none()
                .bg(tintHex(stCol, 0.16))
                .text_size(9.5)
                .font_semibold()
                .text_color(stCol)
                .child(pr.state),
            );
        }),
      );
  }

  render(cx) {
    const t = theme();
    const d = this.data;
    const periodData = d?.periods?.[this.period];
    const all = periodData?.all ?? {};
    const projData = periodData?.projects ?? {};
    const projMeta = d?.projects ?? [];
    const projColors = Object.fromEntries(projMeta.map((p) => [p.id, t[p.color] ?? t.accent]));

    const revs = (all.reviews_grok || 0) + (all.reviews_agy || 0);
    const plans = (all.plans_grok || 0) + (all.plans_agy || 0);

    return v_flex()
      .id("stats-root")
      .size_full()
      .bg(t.background)
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape") this.close();
        else if (e.key === "1") { this.period = "today"; cx.notify(); }
        else if (e.key === "2") { this.period = "week"; cx.notify(); }
        else if (e.key === "3") { this.period = "total"; cx.notify(); }
        else if (e.key === "r") this.fetchFresh(cx, true);
      })
      .child(
        // Compact 40px top bar
        h_flex()
          .h(40)
          .flex_none()
          .px(14)
          .gap(10)
          .items_center()
          .border_b_1()
          .border_color(t.border)
          .child(
            h_flex()
              .gap(7)
              .items_center()
              .child(div().size(7).rounded(4).bg(t.accent))
              .child(div().text_size(13.5).font_semibold().text_color(t.foreground).child("Stats")),
          )
          .child(div().flex_1())
          .child(
            h_flex()
              .p(2)
              .gap(2)
              .rounded(7)
              .bg(t.surface)
              .border_1()
              .border_color(t.border)
              .children(
                PERIODS.map((p) => {
                  const active = this.period === p.key;
                  return div()
                    .id(`st-period-${p.key}`)
                    .px(10)
                    .py(2)
                    .rounded(5)
                    .cursor_pointer()
                    .text_size(11)
                    .font_medium()
                    .bg(active ? tintHex(t.accent, 0.22) : "#00000000")
                    .text_color(active ? t.accent : t.muted)
                    .hover((s) => s.text_color(t.foreground))
                    .on_click((_e, cx) => {
                      this.period = p.key;
                      cx.notify();
                    })
                    .child(p.label);
                }),
              ),
          )
          .child(div().flex_1())
          .when(this.loading, (el) =>
            el.child(svg("mods/workspace-chrome/spinner.svg").size(12).text_color(t.accent).spin(900)),
          )
          .when(!this.loading && Boolean(d?.updated_at), (el) =>
            el.child(div().text_size(10.5).text_color(t.dim).child(d.updated_at)),
          )
          .child(
            div()
              .id("st-refresh")
              .px(5)
              .py(2)
              .rounded(5)
              .text_size(12)
              .text_color(t.muted)
              .hover((s) => s.bg(t.hover).text_color(t.foreground))
              .cursor_pointer()
              .tooltip("Refresh all stats & quotas (r)")
              .on_click((_e, cx) => this.fetchFresh(cx, true))
              .child("↻"),
          )
          .child(
            div()
              .id("st-close")
              .px(5)
              .py(2)
              .rounded(5)
              .text_size(12)
              .text_color(t.muted)
              .hover((s) => s.bg(t.hover).text_color(t.foreground))
              .cursor_pointer()
              .tooltip("Close (Esc)")
              .on_click(() => this.close())
              .child("×"),
          ),
      )
      .child(
        v_flex()
          .id("stats-body")
          .flex_1()
          .overflow_y_scrollbar()
          .p(12)
          .gap(9)
          .child(
            // Row 1: 4 Colorful Hero KPI Cards
            h_flex()
              .gap(9)
              .child(
                this.kpiCard(
                  "COMMITS",
                  all.commits || 0,
                  `${all.repos_active || 0} active repo${(all.repos_active || 0) === 1 ? "" : "s"}`,
                  t.ansi6 ?? t.accent,
                  t,
                ),
              )
              .child(
                this.kpiCard(
                  "PRS",
                  all.prs_total || 0,
                  `${all.prs_merged || 0} merged · ${all.prs_open || 0} open`,
                  t.ansi5 ?? t.accent,
                  t,
                ),
              )
              .child(
                this.kpiCard(
                  "REVIEWS",
                  revs,
                  `${all.reviews_grok || 0} grok · ${all.reviews_agy || 0} agy`,
                  t.ansi2 ?? t.done,
                  t,
                ),
              )
              .child(
                this.kpiCard(
                  "PLANS",
                  plans,
                  `${all.plans_agy || 0} agy · ${all.plans_grok || 0} grok`,
                  t.ansi3 ?? t.working,
                  t,
                ),
              ),
          )
          .child(
            // Row 2: Quotas & Usage
            h_flex()
              .gap(9)
              .items_stretch()
              .child(this.renderQuotaCard(d?.quotas ?? [], d?.grok_quota ?? {}, t))
              .child(this.renderUsageCard(all, t)),
          )
          .child(
            // Row 3: Projects + Last 7 Days
            h_flex()
              .gap(9)
              .items_stretch()
              .child(this.renderProjectsCard(projMeta, projData, t))
              .child(this.renderDailyCard(d?.daily ?? [], t)),
          )
          .child(
            // Row 4: Model Breakdown + Recent PRs side-by-side
            h_flex()
              .gap(9)
              .items_stretch()
              .child(this.renderModelsCard(periodData?.models ?? [], t))
              .child(this.renderRecentPrs(d?.recent_prs ?? [], projColors, t)),
          ),
      );
  }
}
