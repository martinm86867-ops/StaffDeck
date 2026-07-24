import { SaveOutlined, UserOutlined } from '../icons';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Button as UIButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Switch,
  Textarea,
  notify,
} from '@/components/ui';
import { api, TENANT_ID } from '../api/client';
import type { AgentProfileRead, PersonaRead, UIConfigRead } from '../types';

const ENTERPRISE_AGENT_STORAGE_KEY = 'ultrarag_enterprise_agent_scope';

type PersonaForm = {
  agent_name: string;
  agent_description: string;
  system_prompt: string;
};

type UiConfigForm = {
  show_thinking_trace: boolean;
  show_skill_trace: boolean;
  show_tool_trace: boolean;
  reflection_max_rounds: string;
  agent_loop_max_actions: string;
};

const BLANK_PERSONA: PersonaForm = { agent_name: '', agent_description: '', system_prompt: '' };
const DEFAULT_UI_CONFIG: UiConfigForm = {
  show_thinking_trace: true,
  show_skill_trace: true,
  show_tool_trace: true,
  reflection_max_rounds: '1',
  agent_loop_max_actions: '6',
};

function formatDateOnly(value: string): string {
  const normalized = /(?:z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) {
    return value.slice(0, 10);
  }
  return date.toISOString().slice(0, 10);
}

export default function PersonaPage() {
  const [form, setForm] = useState<PersonaForm>(BLANK_PERSONA);
  const [uiForm, setUiForm] = useState<UiConfigForm>(DEFAULT_UI_CONFIG);
  const [loading, setLoading] = useState(false);
  const [uiLoading, setUiLoading] = useState(false);
  const [updatedAt, setUpdatedAt] = useState('');
  const [uiUpdatedAt, setUiUpdatedAt] = useState('');
  const [agents, setAgents] = useState<AgentProfileRead[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState(() => window.localStorage.getItem(ENTERPRISE_AGENT_STORAGE_KEY) || '');
  const selectedAgent = agents.find((agent) => agent.id === selectedAgentId) || null;
  const isOverallPersona = !selectedAgent || selectedAgent.is_overall;

  const updatePersona = (patch: Partial<PersonaForm>) => setForm((prev) => ({ ...prev, ...patch }));
  const updateUiConfig = (patch: Partial<UiConfigForm>) => setUiForm((prev) => ({ ...prev, ...patch }));

  useEffect(() => {
    void loadPersonaScope();
    api
      .get<UIConfigRead>(`/api/enterprise/ui-config?tenant_id=${TENANT_ID}`)
      .then((row) => {
        setUiForm({
          show_thinking_trace: row.show_thinking_trace,
          show_skill_trace: row.show_skill_trace,
          show_tool_trace: row.show_tool_trace,
          reflection_max_rounds: String(row.reflection_max_rounds),
          agent_loop_max_actions: String(row.agent_loop_max_actions),
        });
        setUiUpdatedAt(row.updated_at);
      })
      .catch((error) => notify.error(error.message));
  }, []);

  useEffect(() => {
    const onScopeChange = (event: Event) => {
      const agentId = (event as CustomEvent<{ agentId?: string }>).detail?.agentId || '';
      if (agentId) setSelectedAgentId(agentId);
    };
    window.addEventListener('ultrarag-enterprise-agent-scope-change', onScopeChange);
    return () => window.removeEventListener('ultrarag-enterprise-agent-scope-change', onScopeChange);
  }, []);

  useEffect(() => {
    const agent = agents.find((item) => item.id === selectedAgentId);
    if (agent) {
      if (agent.is_overall) {
        api
          .get<PersonaRead>(`/api/enterprise/persona?tenant_id=${TENANT_ID}`)
          .then((row) => {
            setForm({
              agent_name: agent.name,
              agent_description: agent.description || '',
              system_prompt: agent.persona_prompt || row.system_prompt,
            });
            setUpdatedAt(agent.updated_at || row.updated_at);
          })
          .catch((error) => notify.error(error.message));
        return;
      }
      setForm({
        agent_name: agent.name,
        agent_description: agent.description || '',
        system_prompt: agent.persona_prompt || '',
      });
      setUpdatedAt(agent.updated_at);
      return;
    }
    api
      .get<PersonaRead>(`/api/enterprise/persona?tenant_id=${TENANT_ID}`)
      .then((row) => {
        setForm((prev) => ({ ...prev, system_prompt: row.system_prompt }));
        setUpdatedAt(row.updated_at);
      })
      .catch((error) => notify.error(error.message));
  }, [agents, selectedAgentId]);

  async function loadPersonaScope() {
    try {
      const rows = await api.get<AgentProfileRead[]>(`/api/enterprise/agents?tenant_id=${TENANT_ID}`);
      setAgents(rows);
      setSelectedAgentId((current) => {
        const stored = window.localStorage.getItem(ENTERPRISE_AGENT_STORAGE_KEY);
        const candidate = current || stored || '';
        if (candidate && rows.some((agent) => agent.id === candidate)) return candidate;
        return rows.find((agent) => agent.is_overall)?.id || rows[0]?.id || '';
      });
    } catch (error) {
      notify.error(error instanceof Error ? error.message : 'Failed to load employee scope');
    }
  }

  async function save() {
    if (!form.system_prompt.trim() || (selectedAgent && !form.agent_name.trim())) {
      notify.error('Complete all required fields');
      return;
    }
    setLoading(true);
    try {
      if (selectedAgent) {
        const row = await api.put<AgentProfileRead>(`/api/enterprise/agents/${selectedAgent.id}`, {
          tenant_id: TENANT_ID,
          name: form.agent_name,
          description: form.agent_description,
          persona_prompt: form.system_prompt,
          status: selectedAgent.status,
        });
        setAgents((prev) => prev.map((item) => (item.id === row.id ? { ...row, resources: item.resources } : item)));
        setUpdatedAt(row.updated_at);
        if (row.is_overall) {
          await api.put<PersonaRead>('/api/enterprise/persona', {
            tenant_id: TENANT_ID,
            system_prompt: form.system_prompt,
          });
        }
        window.dispatchEvent(new CustomEvent('ultrarag-enterprise-agent-scope-change', { detail: { agentId: row.id } }));
        notify.success('Role Persona Saved');
      } else {
        const row = await api.put<PersonaRead>('/api/enterprise/persona', {
          tenant_id: TENANT_ID,
          system_prompt: form.system_prompt,
        });
        setUpdatedAt(row.updated_at);
        notify.success('Organization Default Role Persona Saved');
      }
    } catch (error) {
      notify.error(error instanceof Error ? error.message : 'Failed to Save');
    } finally {
      setLoading(false);
    }
  }

  async function saveUiConfig() {
    const reflectionMaxRounds = Number(uiForm.reflection_max_rounds);
    const agentLoopMaxActions = Number(uiForm.agent_loop_max_actions);
    if (Number.isNaN(reflectionMaxRounds) || Number.isNaN(agentLoopMaxActions)) {
      notify.error('Reflection rounds and maximum actions per turn must be numbers.');
      return;
    }
    setUiLoading(true);
    try {
      const row = await api.put<UIConfigRead>('/api/enterprise/ui-config', {
        tenant_id: TENANT_ID,
        show_thinking_trace: uiForm.show_thinking_trace,
        show_skill_trace: uiForm.show_skill_trace,
        show_tool_trace: uiForm.show_tool_trace,
        reflection_max_rounds: reflectionMaxRounds,
        agent_loop_max_actions: agentLoopMaxActions,
      });
      setUiUpdatedAt(row.updated_at);
      notify.success('Display Settings Saved');
    } catch (error) {
      notify.error(error instanceof Error ? error.message : 'Failed to Save');
    } finally {
      setUiLoading(false);
    }
  }

  return (
    <>
      <div className="page-title">
        <div>
          <h3>岗位人设</h3>
        </div>
        <UIButton disabled={loading} onClick={() => void save()}>
          <SaveOutlined />保存</UIButton>
      </div>
      <Card className="editor-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-[6px]"><UserOutlined /> 岗位人设</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-[14px]">
          <LabeledField label="Name">
            <Input value={form.agent_name} placeholder="Digital Employee Name" onChange={(event) => updatePersona({ agent_name: event.target.value })} />
          </LabeledField>
          <LabeledField label="Description">
            <Textarea rows={2} value={form.agent_description} placeholder="Employee Role Description" onChange={(event) => updatePersona({ agent_description: event.target.value })} />
          </LabeledField>
          <LabeledField label="Role Prompt">
            <Textarea
              className="persona-editor"
              rows={12}
              value={form.system_prompt}
              placeholder={isOverallPersona ? 'Input Organization Default Role Persona' : 'Enter a role persona visible only to the current employee'}
              onChange={(event) => updatePersona({ system_prompt: event.target.value })}
            />
          </LabeledField>
          {updatedAt && <span className="text-[12px] text-muted-foreground">最后更新：{formatDateOnly(updatedAt)}</span>}
        </CardContent>
      </Card>
      <Card className="editor-card settings-card">
        <CardHeader>
          <CardTitle>执行记录与展示设置</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-[16px]">
          <SwitchRow label="Show Thinking Status" checked={uiForm.show_thinking_trace} onChange={(next) => updateUiConfig({ show_thinking_trace: next })} />
          <SwitchRow label="Show Skill Execution" checked={uiForm.show_skill_trace} onChange={(next) => updateUiConfig({ show_skill_trace: next })} />
          <SwitchRow label="Display Tool Call" checked={uiForm.show_tool_trace} onChange={(next) => updateUiConfig({ show_tool_trace: next })} />
          <LabeledField label="Reflection Rounds" hint="Set to 0 to disable reflection. Each round lets the model review the current skill and tool results and decide whether to retry another skill or tool.">
            <Input
              type="number"
              min={0}
              max={5}
              step={1}
              value={uiForm.reflection_max_rounds}
              onChange={(event) => updateUiConfig({ reflection_max_rounds: event.target.value })}
            />
          </LabeledField>
          <LabeledField label="Maximum Actions per Turn" hint="Limit how many consecutive decisions and tool calls an employee can make for one user input to prevent infinite loops.">
            <Input
              type="number"
              min={1}
              max={20}
              step={1}
              value={uiForm.agent_loop_max_actions}
              onChange={(event) => updateUiConfig({ agent_loop_max_actions: event.target.value })}
            />
          </LabeledField>
          <UIButton className="self-start" disabled={uiLoading} onClick={() => void saveUiConfig()}>
            <SaveOutlined />保存设置</UIButton>
          {uiUpdatedAt && <span className="text-[12px] text-muted-foreground">最后更新：{formatDateOnly(uiUpdatedAt)}</span>}
        </CardContent>
      </Card>
    </>
  );
}

function LabeledField({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-[6px]">
      <span className="text-[12px] font-medium text-[#464c5e]">{label}</span>
      {hint && <span className="text-[11px] leading-[16px] text-muted-foreground">{hint}</span>}
      {children}
    </label>
  );
}

function SwitchRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (next: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-[16px]">
      <span className="text-[12px] font-medium text-[#464c5e]">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}
