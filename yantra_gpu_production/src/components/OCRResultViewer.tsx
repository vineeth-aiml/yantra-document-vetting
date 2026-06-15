import React from 'react';
import Markdown from 'react-markdown';

export const OCRResultViewer = ({ markdown }: { markdown: string }) => {
  return (
    <div className="h-full overflow-y-auto">
      {markdown ? (
        <div className="prose prose-sm max-w-none text-gray-700">
          <Markdown>{markdown}</Markdown>
        </div>
      ) : (
        <div className="text-center text-gray-500 py-12 flex flex-col items-center">
          <p>No data extracted yet.</p>
        </div>
      )}
    </div>
  );
};
