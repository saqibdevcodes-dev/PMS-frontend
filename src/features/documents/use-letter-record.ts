import { useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { can } from '../../stores/auth';

export type SavedLetter = {
  id: string;
  reference: string;
  revision: number;
  content: { values?: Record<string, string>; hasAttorney?: boolean };
};

export function useLetterRecord(projectId: string) {
  const [params] = useSearchParams();
  const id = params.get('letter');
  const query = useQuery({
    queryKey: ['letter-record', projectId, id],
    queryFn: () => api<SavedLetter>(`/projects/${projectId}/letters/${id}`),
    enabled: Boolean(projectId && id && can('documents.manage')),
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
  return { ...query, requested: Boolean(id && can('documents.manage')) };
}

export function useSaveLetter(projectId: string, kind: string, initial?: SavedLetter) {
  const client = useQueryClient();
  const record = useRef(initial);
  const snapshot = useRef(
    initial
      ? JSON.stringify({
          values: initial.content.values,
          ...(kind === 'Possession' ? { hasAttorney: Boolean(initial.content.hasAttorney) } : {}),
        })
      : '',
  );
  return async (form: { values: Record<string, string>; hasAttorney?: boolean }) => {
    const current = JSON.stringify(form);
    if (record.current && snapshot.current === current) return;
    const existing = record.current;
    const saved = await api<SavedLetter>(
      `/projects/${projectId}/letters${existing ? '/' + existing.id : ''}`,
      {
        method: existing ? 'PATCH' : 'POST',
        body: existing ? { revision: existing.revision, form } : { kind, ...form },
      },
    );
    record.current = saved;
    snapshot.current = current;
    await client.invalidateQueries({ queryKey: ['letter-history', projectId] });
  };
}
