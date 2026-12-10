import { useEffect } from 'react';

// Sets the browser tab title while the page is open
export default function PageTitle({ title, children }) {
  useEffect(() => {
    document.title = `${title} | SameDay`;
    return () => {
      document.title = 'SameDay';
    };
  }, [title]);

  return children;
}
