import { useEffect } from 'react';

// sets the tab title
export default function PageTitle({ title, children }) {
  useEffect(() => {
    document.title = `${title} | SameDay`;
    return () => {
      document.title = 'SameDay';
    };
  }, [title]);

  return children;
}
