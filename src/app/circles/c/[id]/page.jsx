'use client';
import { useParams } from 'next/navigation';
import PersonPage from '../../../../components/PersonPage';

export default function Page() {
  const { id } = useParams();
  let circleId = String(id || '');
  try { circleId = decodeURIComponent(circleId); } catch { /* keep as is */ }
  return <PersonPage key={circleId} circleId={circleId} />;
}
