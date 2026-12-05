interface TurnStep {
  num: string;
  phase: string;
  en: string;
  badge: string;
  action: string;
}

const TURN_STEPS: TurnStep[] = [
  { num: "01", phase: "抽牌回魔", en: "Draw & Mana", badge: "準備", action: "上限 +1 並回滿；可棄一張牌換暫時魔力。" },
  { num: "02", phase: "出牌部署", en: "Deploy", badge: "主要", action: "召喚從者、裝備靈裝、覆蓋伏印或展開結界。" },
  { num: "03", phase: "指定攻擊", en: "Combat", badge: "戰鬥", action: "跨路打敵方前排；同路無阻擋可直接攻擊英雄。" },
  { num: "04", phase: "留費反制", en: "Counter", badge: "回合外", action: "剩餘魔力保留至對手回合，觸發瞬咒與伏印。" },
];

export function TurnFlow() {
  return (
    <section id="flow" className="grain relative border-t border-rule-soft bg-ink py-16 md:py-20">
      <div className="mx-auto max-w-6xl px-5">
        <p className="eyebrow">I — Turn Order</p>
        <h2 className="section-title mt-4 text-3xl sm:text-4xl">回合流程</h2>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TURN_STEPS.map((step) => (
            <div key={step.num} className="plate flex flex-col p-5">
              <div className="flex items-center justify-between border-b border-rule-soft pb-3">
                <span
                  className="text-2xl font-bold tracking-wider text-brass-hi font-display"
                >
                  {step.num}
                </span>
                <span
                  className="border border-rule px-2 py-0.5 text-[0.62rem] tracking-wider text-faint uppercase font-hud"
                >
                  {step.badge}
                </span>
              </div>

              <h3
                className="mt-4 text-lg font-bold text-parchment font-serif"
              >
                {step.phase}
              </h3>
              <p
                className="text-[0.65rem] tracking-[0.2em] text-quill uppercase font-hud"
              >
                {step.en}
              </p>

              <p className="body-cjk mt-3 text-[0.88rem] leading-relaxed">{step.action}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
