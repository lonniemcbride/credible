# ScholarLens — Research Assistant

A comprehensive research assistant application for discovering, analyzing, organizing, and structuring academic sources into research papers.

## Features

### Source Discovery
- Search across multiple academic databases simultaneously:
  - **CrossRef** — comprehensive scholarly metadata
  - **Semantic Scholar** — AI-powered paper understanding with TL;DR summaries
  - **OpenAlex** — open catalog of scholarly works
- Filter by year range, publication type, and source database
- Sort by relevance, citation count, or recency
- Automatic deduplication across databases

### Source Analysis
- **AI-powered content analysis** that reads abstracts and metadata to provide:
  - Automated summary generation
  - Key findings extraction
  - Methodology identification (quantitative, qualitative, experimental, etc.)
  - Strengths and limitations assessment
  - Relevance scoring (0-100%)
  - Recommendation level (high/medium/low)
- View referenced works and citing papers
- Direct links to original sources

### Source Library
- Save sources with one click
- Tag-based organization
- Personal notes on each source
- Filter by tags, projects, or keyword search
- Quick access to analyze or cite any saved source

### Research Projects
- Create focused research projects with:
  - Project name and description
  - Research question definition
  - Source count and section tracking
- Switch between projects easily via sidebar

### Storyboard (Thesis Builder)
- Structure your research paper with drag-and-drop sections
- **Auto-Generate Structure** — creates a standard academic paper template:
  - Abstract, Introduction, Literature Review, Methodology, Results, Discussion, Conclusion, References
- Link specific sources to each section
- Write notes, arguments, and outlines per section
- Reorder sections via drag-and-drop or arrow buttons
- **Export as Markdown** — download your full outline with linked citations

### Citation Generation
- Generate citations in multiple formats:
  - APA 7th Edition
  - MLA 9th Edition
  - Chicago
  - BibTeX
- One-click copy to clipboard

## Getting Started

### Option 1: Open directly
Simply open `index.html` in any modern web browser. No build step or dependencies required.

### Option 2: Use the included server
```bash
node serve.js
```
Then visit `http://localhost:3000`

## Technical Details

- **Zero dependencies** — pure HTML, CSS, and JavaScript
- **Offline-capable** — all data stored in browser localStorage
- **Responsive design** — works on desktop and tablet
- **Dark theme** — designed for extended research sessions
- **Privacy-first** — no data leaves your browser except API queries to public academic databases

## API Usage

This app uses free, public academic APIs:
- [CrossRef REST API](https://api.crossref.org/)
- [Semantic Scholar Academic Graph API](https://api.semanticscholar.org/)
- [OpenAlex API](https://docs.openalex.org/)

No API keys are required. Rate limits may apply for heavy usage.

## Browser Support

- Chrome 90+
- Firefox 88+
- Safari 15+
- Edge 90+
