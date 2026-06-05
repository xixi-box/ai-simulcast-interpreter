import type { GlossaryTerm } from './types';

export const defaultGlossary: GlossaryTerm[] = [
  {
    id: 'term-rag',
    source: 'RAG',
    target: '检索增强生成',
    note: '技术分享中常见的 LLM 架构术语',
  },
  {
    id: 'term-latency',
    source: 'latency',
    target: '延迟',
    note: '同传系统核心指标',
  },
  {
    id: 'term-kubernetes',
    source: 'Kubernetes',
    target: 'Kubernetes 容器编排平台',
    note: '保留英文产品名并补充中文解释',
  },
  {
    id: 'term-vector',
    source: 'vector database',
    target: '向量数据库',
    note: '避免翻译成普通数据库',
  },
];

export function applyGlossary(text: string, glossary: GlossaryTerm[]): string {
  return glossary.reduce((current, term) => {
    const escaped = escapeRegExp(term.source.trim());
    if (!escaped) {
      return current;
    }

    return current.replace(new RegExp(escaped, 'gi'), term.target);
  }, text);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
