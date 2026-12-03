'use client';

/* Sign-in while the page is loading. Same classes as the real page (.lg, .lg-pattern, .lg-stage), so the screen is the same size and
   the word NEST sits where the real letters will appear; only shimmering blocks stand in for the letters. */
export default function LoginSkeleton() {
  return (
    <div className="lg sk-login" role="status" aria-busy="true" aria-label="Loading">
      <div className="lg-pattern" aria-hidden="true" />
      <div className="lg-stage" aria-hidden="true">
        <div className="sk-lg-word">
          {[0, 1, 2, 3].map((i) => <span key={i} className="sk sk-lg-letter" />)}
        </div>
      </div>
    </div>
  );
}
