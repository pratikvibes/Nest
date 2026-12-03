'use client';
import { useParams } from 'next/navigation';
import PersonPage from '../../../../components/PersonPage';

export default function Page() {
  const { id } = useParams();
  let pid = String(id || '');
  try { pid = decodeURIComponent(pid); } catch { /* keep as is */ }
  return <PersonPage key={pid} pid={pid} />;
}
