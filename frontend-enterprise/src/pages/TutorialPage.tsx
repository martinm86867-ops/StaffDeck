import { useEffect } from 'react';
import StaffdeckIcon, { type StaffdeckIconName } from '../components/StaffdeckIcon';

type TocGroup = {
  title: string;
  items: Array<{ id: string; label: string }>;
};

type Feature = {
  title: string;
  subtitle: string;
  body: string;
  icon: StaffdeckIconName;
  proof: string;
};

type QuickStep = {
  title: string;
  body: string;
  outcome: string;
};

type Scenario = {
  title: string;
  body: string;
  stack: string;
  tags: string[];
};

const TOC_GROUPS: TocGroup[] = [
  {
    title: 'Get Started',
    items: [
      { id: 'intro', label: 'Project Overview' },
      { id: 'install', label: 'Installation Guide' },
      { id: 'quickstart', label: 'Quick Start' },
    ],
  },
  {
    title: 'Core Capabilities',
    items: [
      { id: 'core-features', label: 'Capability Overview' },
      { id: 'runtime', label: 'Execution Loop' },
      { id: 'governance', label: 'Governance and Review' },
    ],
  },
  {
    title: 'Architecture Guide',
    items: [
      { id: 'architecture', label: 'Architecture Overview' },
      { id: 'flow', label: 'Execution Flow' },
    ],
  },
  {
    title: 'References and Examples',
    items: [
      { id: 'reference', label: 'Configure Reference' },
      { id: 'development', label: 'Developer Guide' },
      { id: 'showcase', label: 'Examples' },
      { id: 'faq', label: 'FAQ' },
    ],
  },
];

const FEATURES: Feature[] = [
  {
    title: 'Digital Employee',
    subtitle: 'Role Boundaries',
    body: 'Each employee maintains its own role description, service scope, resource bindings, and operations history, separating support, commerce, operations, and knowledge roles.',
    icon: 'user',
    proof: 'Profile / Resources / Permissions',
  },
  {
    title: 'Knowledge Base',
    subtitle: 'Trusted Source',
    body: 'Parse policies, product, delivery, and service standards into searchable chunks, preserving citation trails in replies so answers remain verifiable.',
    icon: 'database',
    proof: 'Document / Bucket / snippet / Citation',
  },
  {
    title: 'Skills',
    subtitle: 'Reusable Capabilities',
    body: 'Package browser, query, document-processing, MCP, and project workflows as skills that multiple employees can reuse and improve.',
    icon: 'spark',
    proof: 'Run Test / Version / Publish',
  },
  {
    title: 'SOP',
    subtitle: 'Flow Constraints',
    body: 'Describe flows with nodes, required information, allowed actions, interruption policy, and response rules. Do not ask again for information already provided.',
    icon: 'filter',
    proof: 'Node / Slot / Action Allowlist',
  },
  {
    title: 'Tools',
    subtitle: 'Business Actions',
    body: 'Use HTTP and built-in tools to connect orders, products, knowledge retrieval, or internal services so employees can query, validate, create, and trigger actions.',
    icon: 'tool',
    proof: 'Schema / Test / Call Logs',
  },
  {
    title: 'Memory',
    subtitle: 'Long-term Context',
    body: 'Retain user preferences, project context, review conclusions, and collaboration habits as searchable records so future conversations can inherit verified context.',
    icon: 'history',
    proof: 'Extract / Recall / Reuse',
  },
  {
    title: 'Scheduled Tasks',
    subtitle: 'Always On',
    body: 'Run employee prompts once, daily, weekly, or monthly for inspections, reports, reminders, exception follow-up, and recurring analysis.',
    icon: 'clock',
    proof: 'Plan / Execute / History',
  },
  {
    title: 'Tracking and Feedback',
    subtitle: 'Operations Loop',
    body: 'Connect routing, tool calls, replies, and improvement evidence with conversation logs, Trace, feedback analysis, and events so failures can be located precisely.',
    icon: 'eye',
    proof: 'Trace / Feedback / Event',
  },
];

const QUICK_STEPS: QuickStep[] = [
  {
    title: 'Build the Runtime Foundation',
    body: 'Prepare an OpenAI-compatible model, single-port service, and demo tenant data so the console, chat, and API docs run from one local entry point.',
    outcome: 'The system starts, pages are accessible, and the model can generate output.',
  },
  {
    title: 'Define a Real Role',
    body: 'Choose a low-risk, process-heavy role first, such as after-sales support, commerce assistant, operations inspection, or internal knowledge assistant.',
    outcome: 'Clear role boundaries, knows what it can handle, what it cannot handle.',
  },
  {
    title: 'Complete Knowledge and SOP',
    body: 'Capture business documents in knowledge bases and break key workflows into nodes, required information, allowed actions, and response rules.',
    outcome: 'Employees follow business rules instead of improvising.',
  },
  {
    title: 'Connect Required Tools',
    body: 'Connect only the tools an employee truly needs, such as order lookup, product purchase, internal queries, or knowledge retrieval.',
    outcome: 'Tool calls are verifiable, and their parameters and results can be reviewed.',
  },
  {
    title: 'Test with Real User Language',
    body: 'Test with real user language, including missing information, complete information, corrections, interruptions, and human handoff, not just standard scripts.',
    outcome: 'The flow skips information already provided and asks for confirmation before critical actions.',
  },
  {
    title: 'Turn results into operational assets',
    body: 'Use Trace, feedback, memory, and scheduled tasks to retain failure reasons, stable standards, and long-running work.',
    outcome: 'Each test can improve the next configuration.',
  },
];

const SCENARIOS: Scenario[] = [
  {
    title: 'After-sales Service Employee',
    body: 'Refund, return, and exchange flows require order confirmation, eligibility checks, reason collection, and controlled commitments, making them ideal for validating SOPs and tool calls.',
    stack: 'After-sales SOP -> Order Lookup Tool -> risk response rules -> Trace Review',
    tags: ['Order Confirmation', 'Eligibility Lookup', 'Hand Off to a Human'],
  },
  {
    title: 'Commerce Assistant',
    body: 'Combine product knowledge, price-comparison skills, and purchase tools for recommendations, price explanations, order confirmation, and result feedback.',
    stack: 'Product Knowledge Base -> Price Comparison Skill -> Purchase SOP -> Tool Result Feedback',
    tags: ['Product Knowledge', 'Price Comparison', 'Order Confirmation'],
  },
  {
    title: 'Operations Persistent Employee',
    body: 'Configure inspections, weekly reports, exception reminders, and follow-ups as scheduled tasks so employees can keep working in the background.',
    stack: 'Scheduled Task -> Run Record -> Memory Retention -> Reuse in the Next Run',
    tags: ['Cron', 'Weekly Report', 'Ongoing Tracking'],
  },
  {
    title: 'Internal Knowledge Assistant',
    body: 'Capture policies, delivery documents, and service standards in a knowledge base, then refine them continuously with citations and feedback.',
    stack: 'Knowledge Base -> Citation Response -> Feedback Analysis -> Knowledge Update',
    tags: ['Policy Q&A', 'Citation Sources', 'Standards Governance'],
  },
];

const ARCHITECTURE_LAYERS = [
  ['Entry Layer', 'Chat handles real user requests; the enterprise console handles configuration, operations, and review.'],
  ['Configuration Layer', 'Models, employees, knowledge bases, skills, SOPs, tools, and scheduled tasks define employee capabilities together.'],
  ['Runtime Layer', 'Router, Agent Loop, Skill Runtime and Response Generator Advance Task.'],
  ['Context Layer', 'Knowledge citations, long-term memory, conversation state, and feedback feed the next decision.'],
  ['Observability Layer', 'Trace, event logs, and feedback analysis make every execution traceable and improvable.'],
];

export default function TutorialPage() {
  useEffect(() => {
    const rawHash = window.location.hash.slice(1);
    if (!rawHash) return undefined;
    let targetId = rawHash;
    try {
      targetId = decodeURIComponent(rawHash);
    } catch {
      targetId = rawHash;
    }

    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(targetId);
      if (!target) return;
      const top = target.getBoundingClientRect().top + window.scrollY - 24;
      const previousScrollBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo(0, Math.max(top, 0));
      document.documentElement.style.scrollBehavior = previousScrollBehavior;
    });

    return () => window.cancelAnimationFrame(frame);
  }, []);

  return (
    <main className="tutorial-doc-page">
      <section className="tutorial-doc-hero" id="intro">
        <div className="tutorial-doc-hero-copy">
          <span className="ui-typography tutorial-doc-eyebrow">StaffDeck Docs</span>
          <h1 className="ui-typography">企业数字员工运行时，从配置到持续运营</h1>
          <p className="ui-typography">StaffDeck 把模型、数字员工、知识库、技能、SOP、工具、记忆、定时任务和 Trace 放到一条链路里，
            让企业拥有可配置、可验证、可复盘的业务流程对话系统。</p>
          <div className="tutorial-doc-actions">
            <a className="tutorial-doc-primary-action" href="#quickstart">快速开始</a>
            <a className="tutorial-doc-secondary-action" href="#core-features">查看核心功能</a>
          </div>
          <div className="tutorial-doc-proof-row">
            <span><strong>8</strong>核心模块</span>
            <span><strong>6</strong>步运行闭环</span>
            <span><strong>4</strong>推荐场景</span>
          </div>
        </div>
        <div className="tutorial-doc-hero-map" aria-label="StaffDeck runtime map">
          <span className="tutorial-doc-map-label">Agent-native business runtime</span>
          <div className="tutorial-doc-map-grid">
            {FEATURES.slice(0, 6).map((feature) => (
              <span key={feature.title}>
                <StaffdeckIcon name={feature.icon} />
                <em>{feature.title}</em>
              </span>
            ))}
          </div>
          <div className="tutorial-doc-map-line">
            <strong>Conversation</strong>
            <i />
            <strong>Workflow</strong>
            <i />
            <strong>Operations</strong>
          </div>
        </div>
      </section>

      <div className="tutorial-doc-shell">
        <aside className="tutorial-doc-nav" aria-label="StaffDeck Single-Page Document Directory">
          <div className="tutorial-doc-nav-title">
            <span>目录</span>
            <strong>页面章节</strong>
          </div>
          {TOC_GROUPS.map((group) => (
            <nav key={group.title}>
              <span>{group.title}</span>
              {group.items.map((item) => (
                <a key={item.id} href={`#${item.id}`}>{item.label}</a>
              ))}
            </nav>
          ))}
        </aside>

        <div className="tutorial-doc-main">

      <section className="tutorial-doc-section tutorial-doc-intro-panel">
        <div>
          <span className="ui-typography tutorial-doc-eyebrow">项目简介</span>
          <h2 className="ui-typography">不是通用 Agent 框架，而是面向业务流程的企业对话运行时</h2>
          <p className="ui-typography">StaffDeck 的核心不是“能聊天”，而是让一个真实岗位拥有自己的配置、资源、执行规则和运营记录。
            每个员工都可以有独立知识、SOP、工具和记忆；每次对话都能回看路由、工具调用、回复和反馈。</p>
        </div>
        <div className="tutorial-doc-pain-grid">
          <span>流程靠人盯</span>
          <span>知识口径漂移</span>
          <span>工具调用不可控</span>
          <span>失败无法复盘</span>
        </div>
      </section>

      <section className="tutorial-doc-section" id="install">
        <SectionHeading
          eyebrow="Getting Started"
          title="Installation and Access"
          body="Recommended single-port startup: the console, chat, and API docs are mounted by one FastAPI process for local demos and external tunnel testing."
        />
        <div className="tutorial-doc-install-grid">
          <div className="tutorial-doc-command-card">
            <span>一键启动</span>
            <code>scripts/dev_up.sh</code>
            <p>构建前端，并挂载对话端、企业端和 API。</p>
          </div>
          <div className="tutorial-doc-command-card">
            <span>后台运Row</span>
            <code>DETACH=1 scripts/dev_up.sh</code>
            <p>适合浏览器验证和长时间演示。</p>
          </div>
          <div className="tutorial-doc-command-card">
            <span>查看状态</span>
            <code>scripts/dev_status.sh</code>
            <p>确认端口、健康检查和日志位置。</p>
          </div>
          <div className="tutorial-doc-command-card">
            <span>停止服务</span>
            <code>scripts/dev_down.sh</code>
            <p>停止脚本托管的本地进程。</p>
          </div>
        </div>
      </section>

      <section className="tutorial-doc-section" id="quickstart">
        <SectionHeading
          eyebrow="Quick Start"
          title="From an Empty System to a Reviewable Employee"
          body="This is not a one-off demo. It is the shortest operating loop: configure, validate, review, and retain."
        />
        <div className="tutorial-doc-steps">
          {QUICK_STEPS.map((step, index) => (
            <article key={step.title} className="tutorial-doc-step">
              <em>{String(index + 1).padStart(2, '0')}</em>
              <div>
                <h3 className="ui-typography">{step.title}</h3>
                <p className="ui-typography">{step.body}</p>
              </div>
              <strong>{step.outcome}</strong>
            </article>
          ))}
        </div>
      </section>

      <section className="tutorial-doc-section" id="core-features">
        <SectionHeading
          eyebrow="Core Features"
          title="Core capabilities form one employee operating system, not isolated features."
          body="PilotDeck groups capabilities into WorkSpace, Router, Memory, Always On, and Gateway. StaffDeck applies them to enterprise digital employees with role boundaries, knowledge governance, workflow execution, tool calls, and operational review."
        />
        <div className="tutorial-doc-feature-grid">
          {FEATURES.map((feature) => (
            <article key={feature.title} className="tutorial-doc-feature">
              <span><StaffdeckIcon name={feature.icon} /></span>
              <em>{feature.subtitle}</em>
              <strong>{feature.title}</strong>
              <p>{feature.body}</p>
              <small>{feature.proof}</small>
            </article>
          ))}
        </div>
      </section>

      <section className="tutorial-doc-section tutorial-doc-runtime" id="runtime">
        <SectionHeading
          eyebrow="Runtime Loop"
          title="How a business request moves forward"
          body="StaffDeck conversations are not single-turn Q&A. They form a traceable execution chain across routing, knowledge, skills, SOPs, tools, and response generation."
        />
        <div className="tutorial-doc-loop">
          {['User Message', 'Router Determine', 'SOP / Skill Advance', 'Knowledge and Tool Call', 'Response Generation', 'Trace / Feedback / Memory'].map((item) => (
            <span key={item}>{item}</span>
          ))}
        </div>
      </section>

      <section className="tutorial-doc-section" id="governance">
        <SectionHeading
          eyebrow="Operations"
          title="Make AI Employees Operable and Governable"
          body="Production enterprise AI must show what it did, why it did it, where it failed, and how to improve next time."
        />
        <div className="tutorial-doc-governance-grid">
          {['Conversation logs record the input and output of every turn.', 'Trace Shows Routing, Slots, and Tool Calls', 'Use Feedback Analysis to Identify Failure Causes', 'Memory Retains Long-term Preferences and Review Conclusions', 'Scheduled tasks make recurring work persistent', 'Marketplace Capabilities Copy and reuse'].map((item) => (
            <span key={item}><StaffdeckIcon name="check" />{item}</span>
          ))}
        </div>
      </section>

      <section className="tutorial-doc-section" id="architecture">
        <SectionHeading
          eyebrow="Architecture"
          title="Architecture Overview"
          body="This repository contains the backend service, enterprise console, and chat experience. The console configures, chat consumes, and the backend runs conversations, knowledge, tools, and tasks."
        />
        <div className="tutorial-doc-architecture">
          {ARCHITECTURE_LAYERS.map(([title, body]) => (
            <article key={title}>
              <strong>{title}</strong>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="tutorial-doc-section" id="flow">
        <SectionHeading
          eyebrow="Execution Flow"
          title="Core Execution Flow"
          body="Every step from user message to final reply should have evidence in logs and Trace."
        />
        <pre className="tutorial-doc-code">{`User message
  -> Chat API
  -> Router
  -> Skill / SOP / Knowledge / Tool
  -> Agent Loop
  -> Response Generator
  -> Trace / Feedback / Memory`}</pre>
      </section>

      <section className="tutorial-doc-section" id="reference">
        <SectionHeading
          eyebrow="Reference"
          title="Configure Reference"
          body="These are configuration checks and acceptance criteria, not navigation shortcuts."
        />
        <div className="tutorial-doc-reference-grid">
          <span>模型：默认模型唯一，测试连接成功，密钥脱敏展示。</span>
          <span>员工：岗位边界明确，资源绑定清楚，状态可管理。</span>
          <span>知识：文档解析完成，能命中引用，口径可复查。</span>
          <span>SOP：节点、槽位、允许动作和回复规则明确。</span>
          <span>工具：参数 schema 可验证，测试调用有结果。</span>
          <span>运营：日志、Trace、反馈、记忆能形成闭环。</span>
        </div>
      </section>

      <section className="tutorial-doc-section" id="development">
        <SectionHeading
          eyebrow="Development"
          title="Developer Guide"
          body="Keep one principle during development: configuration changes must be runtime-verifiable, and failures must be explainable through Trace."
        />
        <div className="tutorial-doc-dev-grid">
          <div><code>scripts/dev_status.sh</code><span>查看当前服务状态</span></div>
          <div><code>scripts/dev_down.sh</code><span>停止单端口服务</span></div>
          <div><code>cd backend && .venv/bin/pytest</code><span>运行后端测试</span></div>
          <div><code>cd frontend-enterprise && npm run build</code><span>验证企业端构建</span></div>
        </div>
      </section>

      <section className="tutorial-doc-section" id="showcase">
        <SectionHeading
          eyebrow="Showcase"
          title="Enterprise scenarios to pilot first"
          body="Start with low-risk, process-heavy, reviewable tasks, then gradually connect stronger tools and higher-risk actions."
        />
        <div className="tutorial-doc-showcase-grid">
          {SCENARIOS.map((scenario) => (
            <article key={scenario.title}>
              <h3 className="ui-typography">{scenario.title}</h3>
              <p className="ui-typography">{scenario.body}</p>
              <code>{scenario.stack}</code>
              <div>
                {scenario.tags.map((tag) => <span key={tag} className="ui-tag">{tag}</span>)}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="tutorial-doc-section" id="faq">
        <SectionHeading
          eyebrow="FAQ"
          title="Troubleshooting"
          body="Most issues can be diagnosed across six layers: model, knowledge, SOP, tools, permissions, and Trace."
        />
        <div className="tutorial-doc-faq">
          <details open>
            <summary>模型测试失败怎么办？</summary>
            <p>检查 API Key、Base URL 是否包含 `/v1`、模型 ID、余额和网络。先让默认模型测试通过，再验证对话端。</p>
          </details>
          <details>
            <summary>SOP 为什么重复追问？</summary>
            <p>检查节点 instruction、expected_user_info 和槽位抽取策略，确保已满足信息会被跳过。</p>
          </details>
          <details>
            <summary>工具没有被调用怎么办？</summary>
            <p>检查 SOP 节点 allowed_actions、工具启用状态、参数 schema 和当前员工绑定关系。</p>
          </details>
          <details>
            <summary>知识库没有引用怎么办？</summary>
            <p>检查文档解析状态、知识库是否绑定到当前员工，以及问题是否覆盖文档中的关键概念。</p>
          </details>
        </div>
      </section>
        </div>
      </div>
    </main>
  );
}

function SectionHeading({ eyebrow, title, body }: { eyebrow: string; title: string; body: string }) {
  return (
    <div className="tutorial-doc-section-heading">
      <span className="ui-typography tutorial-doc-eyebrow">{eyebrow}</span>
      <h2 className="ui-typography">{title}</h2>
      <p className="ui-typography">{body}</p>
    </div>
  );
}
