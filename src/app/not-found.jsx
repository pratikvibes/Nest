import Link from 'next/link';
import { NestIllustration } from '../components/Illustrations';

export default function NotFound() {
  return (
    <div className="empty-page">
      <NestIllustration className="empty-art" />
      <h1>This nest is empty</h1>
      <p>The page you wanted isn’t here.</p>
      <Link href="/" className="btn btn-orange">Back home</Link>
    </div>
  );
}
