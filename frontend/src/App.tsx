import React, { useRef, useState } from 'react';
import { AppSection, PdfFileRecord } from './types/pdf';
import { loadPdfDocument } from './utils/pdfLoader';
import { Sidebar } from './components/layout/Sidebar';
import { AboutModal } from './components/layout/AboutModal';
import { Dropzone } from './components/layout/Dropzone';
import { EditorWorkspace } from './components/editor/EditorWorkspace';
import { ConverterPanel } from './components/converter/ConverterPanel';
import { CompressPanel } from './components/compress/CompressPanel';

const DROPZONE_COPY: Record<
  AppSection,
  { title: string; subtitle: string; button: string }
> = {
  edit: {
    title: 'Edit & Annotate PDF',
    subtitle:
      'Upload a PDF to edit text, add annotations, draw, highlight, insert images, watermark, redact, or crop.',
    button: 'Upload PDF to Edit',
  },
  compress: {
    title: 'Compress PDF',
    subtitle:
      'Reduce PDF file size while keeping crisp text and image quality.',
    button: 'Upload PDF to Compress',
  },
  convert: {
    title: 'Convert PDF',
    subtitle:
      'Upload a PDF to convert it into JPG images, editable Word (.docx), or Excel (.xlsx).',
    button: 'Upload PDF to Convert',
  },
};

export function App() {
  const [activeSection, setActiveSection] = useState<AppSection>('edit');
  const [pdfFile, setPdfFile] = useState<PdfFileRecord | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const handleLoadFile = async (file: File) => {
    setIsLoadingFile(true);
    setFileError(null);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      const doc = await loadPdfDocument(bytes);
      const pageCount = doc.numPages;
      await doc.destroy();

      setPdfFile({
        name: file.name,
        size: file.size,
        bytes,
        pageCount,
      });
    } catch (err) {
      setFileError(
        err instanceof Error ? err.message : 'Unable to read this PDF file.'
      );
    } finally {
      setIsLoadingFile(false);
    }
  };

  const triggerReplaceFile = () => {
    replaceInputRef.current?.click();
  };

  const handleReplaceInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) handleLoadFile(file);
  };

  const copy = DROPZONE_COPY[activeSection];

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#eef2f6]">
      <input
        ref={replaceInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={handleReplaceInput}
      />

      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onOpenAbout={() => setIsAboutOpen(true)}
      />

      <AboutModal isOpen={isAboutOpen} onClose={() => setIsAboutOpen(false)} />

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {fileError && (
          <div className="m-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
            {fileError}
          </div>
        )}

        {!pdfFile ? (
          <Dropzone
            title={copy.title}
            subtitle={copy.subtitle}
            accentLabel={copy.button}
            isLoading={isLoadingFile}
            onFileSelected={handleLoadFile}
          />
        ) : activeSection === 'edit' ? (
          <EditorWorkspace
            pdfFile={pdfFile}
            onReplacePdf={triggerReplaceFile}
            onQuickSwitch={(sec) => setActiveSection(sec)}
          />
        ) : activeSection === 'compress' ? (
          <CompressPanel pdfFile={pdfFile} onReplacePdf={triggerReplaceFile} />
        ) : (
          <ConverterPanel pdfFile={pdfFile} onReplacePdf={triggerReplaceFile} />
        )}
      </main>
    </div>
  );
}

export default App;
