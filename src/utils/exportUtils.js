import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

export async function exportToPDF(elementId = 'resume-preview') {
  const element = document.getElementById(elementId);
  if (!element) throw new Error('Resume element not found');

  // Make sure the template's web font is ready before taking the snapshot.
  await document.fonts.ready;

  // html2canvas measures text baselines with an inline <img>. Tailwind makes images
  // display:block, which shifts all text down, so undo that during the snapshot.
  const baselineFix = document.createElement('style');
  baselineFix.textContent = 'img { display: inline !important; }';
  document.head.appendChild(baselineFix);

  let canvas;
  try {
    canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      // Lay out at A4 width regardless of how wide the on-screen preview is.
      onclone: (_doc, clonedElement) => { clonedElement.style.width = '210mm'; },
    });
  } finally {
    baselineFix.remove();
  }

  const imgData = canvas.toDataURL('image/png');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

  // Ignore sub-millimetre rounding so a one-page resume doesn't get a blank page.
  const tolerance = 1;
  let position = 0;
  const pageHeight = pdf.internal.pageSize.getHeight();

  if (pdfHeight <= pageHeight + tolerance) {
    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
  } else {
    let heightLeft = pdfHeight;
    pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, pdfHeight);
    heightLeft -= pageHeight;
    while (heightLeft > tolerance) {
      position = heightLeft - pdfHeight;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, pdfHeight);
      heightLeft -= pageHeight;
    }
  }

  pdf.save('resume.pdf');
}

export async function exportToDOCX(resumeData) {
  const { Document, Paragraph, TextRun, HeadingLevel, AlignmentType, Packer } = await import('docx');

  const { fullName, email, phone, location, summary, experience, education, skills, projects } = resumeData;

  const contactLine = [email, phone, location].filter(Boolean).join(' | ');

  const doc = new Document({
    sections: [{
      properties: {},
      children: [
        new Paragraph({
          text: fullName,
          heading: HeadingLevel.TITLE,
          alignment: AlignmentType.CENTER,
        }),
        new Paragraph({
          children: [new TextRun({ text: contactLine, color: '666666', size: 20 })],
          alignment: AlignmentType.CENTER,
        }),
        new Paragraph({ text: '' }),

        ...(summary ? [
          new Paragraph({ text: 'PROFESSIONAL SUMMARY', heading: HeadingLevel.HEADING_2 }),
          new Paragraph({ text: summary }),
          new Paragraph({ text: '' }),
        ] : []),

        ...(experience?.length ? [
          new Paragraph({ text: 'EXPERIENCE', heading: HeadingLevel.HEADING_2 }),
          ...experience.flatMap(exp => [
            new Paragraph({
              children: [
                new TextRun({ text: exp.title || '', bold: true }),
                new TextRun({ text: ` — ${exp.company || ''}`, color: '888888' }),
              ]
            }),
            new Paragraph({
              children: [new TextRun({ text: `${exp.startDate || ''} – ${exp.endDate || 'Present'}`, color: '999999', size: 18 })]
            }),
            ...(exp.description ? exp.description.split('\n').filter(Boolean).map(line =>
              new Paragraph({ text: `• ${line}`, indent: { left: 360 } })
            ) : []),
            new Paragraph({ text: '' }),
          ]),
        ] : []),

        ...(education?.length ? [
          new Paragraph({ text: 'EDUCATION', heading: HeadingLevel.HEADING_2 }),
          ...education.flatMap(edu => [
            new Paragraph({ children: [new TextRun({ text: edu.degree || '', bold: true })] }),
            new Paragraph({ children: [new TextRun({ text: `${edu.school || ''} | ${edu.year || ''}`, color: '888888' })] }),
            new Paragraph({ text: '' }),
          ]),
        ] : []),

        ...(skills?.length ? [
          new Paragraph({ text: 'SKILLS', heading: HeadingLevel.HEADING_2 }),
          new Paragraph({ text: skills.join(' • ') }),
          new Paragraph({ text: '' }),
        ] : []),

        ...(projects?.length ? [
          new Paragraph({ text: 'PROJECTS', heading: HeadingLevel.HEADING_2 }),
          ...projects.flatMap(proj => [
            new Paragraph({ children: [new TextRun({ text: proj.name || '', bold: true })] }),
            new Paragraph({ text: proj.description || '' }),
            new Paragraph({ text: '' }),
          ]),
        ] : []),
      ],
    }],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'resume.docx'; a.click();
  URL.revokeObjectURL(url);
}
