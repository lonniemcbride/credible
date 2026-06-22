// ScholarLens - Research Assistant Application
// ===========================================

(function() {
'use strict';

// === Data Store ===
const Store = {
    get(key) {
        try {
            const data = localStorage.getItem(`scholarlens_${key}`);
            return data ? JSON.parse(data) : null;
        } catch(e) { return null; }
    },
    set(key, value) {
        localStorage.setItem(`scholarlens_${key}`, JSON.stringify(value));
    },
    getProjects() { return this.get('projects') || []; },
    setProjects(p) { this.set('projects', p); },
    getSources() { return this.get('sources') || []; },
    setSources(s) { this.set('sources', s); },
    getStoryboard(projectId) { return this.get(`storyboard_${projectId}`) || []; },
    setStoryboard(projectId, sections) { this.set(`storyboard_${projectId}`, sections); },
    getActiveProject() { return this.get('activeProject'); },
    setActiveProject(id) { this.set('activeProject', id); }
};

// === API Layer ===
const API = {
    async searchCrossRef(query, filters = {}) {
        const params = new URLSearchParams({
            query: query,
            rows: 20,
            select: 'DOI,title,author,abstract,published-print,published-online,type,is-referenced-by-count,container-title,publisher,URL,subject'
        });
        if (filters.yearFrom) params.append('filter', `from-pub-date:${filters.yearFrom}`);
        if (filters.yearTo) params.append('filter', `until-pub-date:${filters.yearTo}`);
        if (filters.type && filters.type !== 'all') params.append('filter', `type:${filters.type}`);
        if (filters.sort === 'cited') params.append('sort', 'is-referenced-by-count');
        else if (filters.sort === 'recent') params.append('sort', 'published');

        const response = await fetch(`https://api.crossref.org/works?${params}`);
        if (!response.ok) throw new Error('CrossRef API error');
        const data = await response.json();
        return data.message.items.map(item => this.normalizeCrossRef(item));
    },

    async searchSemanticScholar(query, filters = {}) {
        const params = new URLSearchParams({
            query: query,
            limit: 20,
            fields: 'title,authors,abstract,year,citationCount,venue,externalIds,url,publicationTypes,tldr,fieldsOfStudy'
        });
        if (filters.yearFrom || filters.yearTo) {
            const from = filters.yearFrom || '1900';
            const to = filters.yearTo || '2026';
            params.append('year', `${from}-${to}`);
        }

        const response = await fetch(`https://api.semanticscholar.org/graph/v1/paper/search?${params}`);
        if (!response.ok) throw new Error('Semantic Scholar API error');
        const data = await response.json();
        return (data.data || []).map(item => this.normalizeSemanticScholar(item));
    },

    async searchOpenAlex(query, filters = {}) {
        const params = new URLSearchParams({
            search: query,
            per_page: 20,
            select: 'id,doi,title,authorships,abstract_inverted_index,publication_year,cited_by_count,type,primary_location,concepts'
        });
        if (filters.yearFrom) params.append('filter', `publication_year:>${parseInt(filters.yearFrom)-1}`);
        if (filters.yearTo) params.append('filter', `publication_year:<${parseInt(filters.yearTo)+1}`);
        if (filters.sort === 'cited') params.append('sort', 'cited_by_count:desc');
        else if (filters.sort === 'recent') params.append('sort', 'publication_year:desc');

        const response = await fetch(`https://api.openalex.org/works?${params}`, {
            headers: { 'Accept': 'application/json' }
        });
        if (!response.ok) throw new Error('OpenAlex API error');
        const data = await response.json();
        return (data.results || []).map(item => this.normalizeOpenAlex(item));
    },


    normalizeCrossRef(item) {
        const published = item['published-print'] || item['published-online'] || {};
        const dateParts = published['date-parts'] ? published['date-parts'][0] : [];
        return {
            id: item.DOI || `cr_${Date.now()}_${Math.random()}`,
            doi: item.DOI,
            title: Array.isArray(item.title) ? item.title[0] : item.title || 'Untitled',
            authors: (item.author || []).map(a => `${a.given || ''} ${a.family || ''}`).filter(Boolean),
            abstract: item.abstract ? item.abstract.replace(/<[^>]*>/g, '') : '',
            year: dateParts[0] || null,
            citationCount: item['is-referenced-by-count'] || 0,
            venue: Array.isArray(item['container-title']) ? item['container-title'][0] : '',
            type: item.type || 'unknown',
            url: item.URL || (item.DOI ? `https://doi.org/${item.DOI}` : ''),
            source: 'CrossRef',
            subjects: item.subject || [],
            publisher: item.publisher || ''
        };
    },

    normalizeSemanticScholar(item) {
        return {
            id: (item.externalIds && item.externalIds.DOI) || item.paperId || `ss_${Date.now()}_${Math.random()}`,
            doi: item.externalIds && item.externalIds.DOI,
            title: item.title || 'Untitled',
            authors: (item.authors || []).map(a => a.name),
            abstract: item.abstract || '',
            year: item.year,
            citationCount: item.citationCount || 0,
            venue: item.venue || '',
            type: (item.publicationTypes || [])[0] || 'unknown',
            url: item.url || '',
            source: 'Semantic Scholar',
            tldr: item.tldr ? item.tldr.text : '',
            fieldsOfStudy: item.fieldsOfStudy || []
        };
    },

    normalizeOpenAlex(item) {
        let abstract = '';
        if (item.abstract_inverted_index) {
            const words = [];
            for (const [word, positions] of Object.entries(item.abstract_inverted_index)) {
                for (const pos of positions) {
                    words[pos] = word;
                }
            }
            abstract = words.join(' ');
        }
        const authors = (item.authorships || []).map(a => a.author ? a.author.display_name : '').filter(Boolean);
        const venue = item.primary_location && item.primary_location.source ? item.primary_location.source.display_name : '';
        
        return {
            id: item.doi || item.id || `oa_${Date.now()}_${Math.random()}`,
            doi: item.doi ? item.doi.replace('https://doi.org/', '') : null,
            title: item.title || 'Untitled',
            authors: authors,
            abstract: abstract,
            year: item.publication_year,
            citationCount: item.cited_by_count || 0,
            venue: venue,
            type: item.type || 'unknown',
            url: item.doi || item.id || '',
            source: 'OpenAlex',
            concepts: (item.concepts || []).slice(0, 5).map(c => c.display_name)
        };
    },


    async search(query, filters = {}) {
        const source = filters.source || 'all';
        let results = [];
        const errors = [];

        if (source === 'all' || source === 'crossref') {
            try { results = results.concat(await this.searchCrossRef(query, filters)); }
            catch(e) { errors.push('CrossRef: ' + e.message); }
        }
        if (source === 'all' || source === 'semantic') {
            try { results = results.concat(await this.searchSemanticScholar(query, filters)); }
            catch(e) { errors.push('Semantic Scholar: ' + e.message); }
        }
        if (source === 'all' || source === 'openalex') {
            try { results = results.concat(await this.searchOpenAlex(query, filters)); }
            catch(e) { errors.push('OpenAlex: ' + e.message); }
        }

        // Deduplicate by DOI
        const seen = new Set();
        results = results.filter(r => {
            if (r.doi && seen.has(r.doi)) return false;
            if (r.doi) seen.add(r.doi);
            return true;
        });

        // Sort
        if (filters.sort === 'cited') {
            results.sort((a, b) => (b.citationCount || 0) - (a.citationCount || 0));
        } else if (filters.sort === 'recent') {
            results.sort((a, b) => (b.year || 0) - (a.year || 0));
        }

        return { results, errors };
    },

    async getFullText(doi) {
        // Try to get full text via Semantic Scholar's TLDR/abstract
        // and CrossRef's abstract
        const details = {};
        
        if (doi) {
            try {
                const response = await fetch(`https://api.semanticscholar.org/graph/v1/paper/DOI:${doi}?fields=title,abstract,tldr,authors,year,citationCount,references.title,citations.title,venue,fieldsOfStudy,publicationTypes`);
                if (response.ok) {
                    const data = await response.json();
                    details.abstract = data.abstract || '';
                    details.tldr = data.tldr ? data.tldr.text : '';
                    details.references = (data.references || []).slice(0, 10).map(r => r.title).filter(Boolean);
                    details.citations = (data.citations || []).slice(0, 10).map(c => c.title).filter(Boolean);
                    details.fieldsOfStudy = data.fieldsOfStudy || [];
                }
            } catch(e) { /* silent */ }
        }

        return details;
    }
};

// === Analysis Engine ===
const Analyzer = {
    analyze(source, fullTextData = {}) {
        const analysis = {
            summary: this.generateSummary(source, fullTextData),
            methodology: this.assessMethodology(source, fullTextData),
            keyFindings: this.extractKeyFindings(source, fullTextData),
            relevance: this.assessRelevance(source),
            strengths: this.assessStrengths(source, fullTextData),
            limitations: this.assessLimitations(source, fullTextData),
            relatedWork: fullTextData.references || [],
            citedBy: fullTextData.citations || [],
            recommendation: this.generateRecommendation(source, fullTextData)
        };
        return analysis;
    },

    generateSummary(source, data) {
        let summary = '';
        if (data.tldr) {
            summary = data.tldr;
        } else if (source.abstract) {
            summary = source.abstract.length > 300 
                ? source.abstract.substring(0, 300) + '...' 
                : source.abstract;
        }
        if (!summary) {
            summary = `This ${source.type || 'article'} by ${(source.authors || []).slice(0, 3).join(', ')} was published in ${source.year || 'unknown year'} in ${source.venue || 'an academic venue'}.`;
        }
        return summary;
    },

    assessMethodology(source, data) {
        const abstract = (source.abstract || '').toLowerCase();
        const methods = [];
        
        const methodKeywords = {
            'Quantitative Analysis': ['quantitative', 'statistical', 'regression', 'correlation', 'anova', 'chi-square', 'sample size'],
            'Qualitative Research': ['qualitative', 'interview', 'ethnograph', 'grounded theory', 'thematic analysis', 'phenomenol'],
            'Experimental Design': ['experiment', 'randomized', 'control group', 'treatment group', 'double-blind', 'placebo'],
            'Survey/Questionnaire': ['survey', 'questionnaire', 'likert', 'respondent', 'self-report'],
            'Meta-Analysis': ['meta-analysis', 'systematic review', 'pooled', 'effect size'],
            'Case Study': ['case study', 'case-study', 'single case', 'in-depth analysis'],
            'Computational/Simulation': ['simulation', 'computational', 'algorithm', 'machine learning', 'neural network', 'model'],
            'Literature Review': ['literature review', 'review of', 'scoping review', 'narrative review'],
            'Longitudinal Study': ['longitudinal', 'follow-up', 'prospective', 'cohort'],
            'Cross-Sectional': ['cross-sectional', 'cross sectional', 'snapshot', 'point-in-time']
        };

        for (const [method, keywords] of Object.entries(methodKeywords)) {
            if (keywords.some(kw => abstract.includes(kw))) {
                methods.push(method);
            }
        }
        
        return methods.length > 0 ? methods : ['Methodology not explicitly identifiable from abstract'];
    },


    extractKeyFindings(source, data) {
        const abstract = source.abstract || '';
        const findings = [];
        
        // Look for result/finding indicators in the abstract
        const sentences = abstract.split(/[.!?]+/).filter(s => s.trim().length > 20);
        const findingIndicators = ['result', 'found', 'show', 'demonstrate', 'reveal', 'suggest', 'indicate', 'conclude', 'significant', 'evidence'];
        
        for (const sentence of sentences) {
            const lower = sentence.toLowerCase();
            if (findingIndicators.some(indicator => lower.includes(indicator))) {
                findings.push(sentence.trim() + '.');
            }
        }
        
        if (findings.length === 0 && sentences.length > 0) {
            // Take the last 1-2 sentences as they often contain conclusions
            findings.push(...sentences.slice(-2).map(s => s.trim() + '.'));
        }
        
        return findings.slice(0, 5);
    },

    assessRelevance(source) {
        let score = 50; // Base score
        
        // Citation impact
        if (source.citationCount > 100) score += 20;
        else if (source.citationCount > 50) score += 15;
        else if (source.citationCount > 20) score += 10;
        else if (source.citationCount > 5) score += 5;
        
        // Recency bonus
        const currentYear = new Date().getFullYear();
        if (source.year) {
            const age = currentYear - source.year;
            if (age <= 2) score += 15;
            else if (age <= 5) score += 10;
            else if (age <= 10) score += 5;
        }
        
        // Has abstract (content available)
        if (source.abstract && source.abstract.length > 100) score += 10;
        
        // Published in venue
        if (source.venue) score += 5;
        
        return Math.min(100, score);
    },

    assessStrengths(source, data) {
        const strengths = [];
        if (source.citationCount > 50) strengths.push(`Highly cited (${source.citationCount} citations) indicating significant impact`);
        if (source.citationCount > 10) strengths.push(`Well-cited work (${source.citationCount} citations)`);
        if (source.venue) strengths.push(`Published in ${source.venue}`);
        if (source.abstract && source.abstract.length > 200) strengths.push('Detailed abstract available for preliminary assessment');
        if (data.references && data.references.length > 0) strengths.push(`References ${data.references.length}+ related works`);
        if (source.year && source.year >= new Date().getFullYear() - 3) strengths.push('Recent publication with current data');
        if (source.authors && source.authors.length > 2) strengths.push('Multi-author collaboration');
        return strengths.length > 0 ? strengths : ['Standard academic publication'];
    },

    assessLimitations(source, data) {
        const limitations = [];
        if (!source.abstract || source.abstract.length < 50) limitations.push('Limited abstract - full text review recommended');
        if (source.citationCount === 0) limitations.push('No citations yet - may be very recent or niche');
        if (!source.doi) limitations.push('No DOI available - verification of source recommended');
        if (source.year && source.year < new Date().getFullYear() - 10) limitations.push('Older publication - findings may need to be verified with recent literature');
        return limitations.length > 0 ? limitations : ['No significant limitations identified'];
    },

    generateRecommendation(source, data) {
        const relevance = this.assessRelevance(source);
        if (relevance >= 80) return { level: 'high', text: 'Highly recommended as a primary source. Strong citation impact and relevance.' };
        if (relevance >= 60) return { level: 'medium', text: 'Recommended for review. Good potential contribution to research.' };
        return { level: 'low', text: 'Consider reviewing for background context. May have limited direct relevance.' };
    }
};


// === UI Controller ===
const UI = {
    init() {
        this.bindNavigation();
        this.bindSearch();
        this.bindProjects();
        this.bindStoryboard();
        this.bindModal();
        this.loadActiveProject();
        this.renderProjectSelector();
    },

    // --- Navigation ---
    bindNavigation() {
        document.querySelectorAll('.nav-item').forEach(btn => {
            btn.addEventListener('click', () => {
                const view = btn.dataset.view;
                this.switchView(view);
            });
        });
    },

    switchView(viewName) {
        document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
        
        const navBtn = document.querySelector(`.nav-item[data-view="${viewName}"]`);
        const view = document.getElementById(`view-${viewName}`);
        
        if (navBtn) navBtn.classList.add('active');
        if (view) view.classList.add('active');
        
        // Refresh view content
        if (viewName === 'library') this.renderLibrary();
        if (viewName === 'projects') this.renderProjects();
        if (viewName === 'storyboard') this.renderStoryboard();
    },

    // --- Search ---
    bindSearch() {
        const searchBtn = document.getElementById('search-btn');
        const searchInput = document.getElementById('search-input');
        
        searchBtn.addEventListener('click', () => this.performSearch());
        searchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.performSearch();
        });
    },

    async performSearch() {
        const query = document.getElementById('search-input').value.trim();
        if (!query) return;

        const filters = {
            source: document.getElementById('filter-source').value,
            yearFrom: document.getElementById('filter-year-from').value,
            yearTo: document.getElementById('filter-year-to').value,
            type: document.getElementById('filter-type').value,
            sort: document.getElementById('filter-sort').value
        };

        const resultsContainer = document.getElementById('search-results');
        resultsContainer.innerHTML = '<div class="loading-spinner"><div class="spinner"></div></div>';

        try {
            const { results, errors } = await API.search(query, filters);
            
            if (errors.length > 0) {
                console.warn('Search errors:', errors);
            }

            if (results.length === 0) {
                resultsContainer.innerHTML = `
                    <div class="empty-state">
                        <h3>No Results Found</h3>
                        <p>Try adjusting your search terms or filters. ${errors.length > 0 ? '<br>Some databases returned errors: ' + errors.join(', ') : ''}</p>
                    </div>`;
                return;
            }

            resultsContainer.innerHTML = `<p style="color: var(--text-muted); font-size: 13px; margin-bottom: 12px;">${results.length} results found${errors.length > 0 ? ' (some databases unavailable)' : ''}</p>`;
            results.forEach(result => {
                resultsContainer.appendChild(this.createResultCard(result));
            });
        } catch(e) {
            resultsContainer.innerHTML = `
                <div class="empty-state">
                    <h3>Search Error</h3>
                    <p>Unable to reach academic databases. Please check your connection and try again.</p>
                </div>`;
        }
    },


    createResultCard(result) {
        const card = document.createElement('div');
        card.className = 'result-card';
        
        const isSaved = Store.getSources().some(s => s.id === result.id);
        const authors = (result.authors || []).slice(0, 4).join(', ') + (result.authors && result.authors.length > 4 ? ' et al.' : '');
        
        card.innerHTML = `
            <div class="result-card-header">
                <h3 class="result-title">
                    ${result.url ? `<a href="${result.url}" target="_blank" rel="noopener">${this.escapeHtml(result.title)}</a>` : this.escapeHtml(result.title)}
                </h3>
                <span class="tag">${result.source}</span>
            </div>
            <div class="result-meta">
                ${authors ? `<span>${authors}</span>` : ''}
                ${result.year ? `<span>${result.year}</span>` : ''}
                ${result.venue ? `<span>${result.venue}</span>` : ''}
                ${result.citationCount ? `<span>${result.citationCount} citations</span>` : ''}
                ${result.type && result.type !== 'unknown' ? `<span class="tag tag-success">${result.type}</span>` : ''}
            </div>
            ${result.abstract ? `<p class="result-abstract">${this.escapeHtml(result.abstract)}</p>` : ''}
            <div class="result-actions">
                <button class="btn-save ${isSaved ? 'saved' : ''}" data-id="${result.id}">
                    ${isSaved ? '&#10003; Saved' : '&#43; Save'}
                </button>
                <button class="btn-analyze" data-id="${result.id}">Analyze</button>
                <button class="btn-cite" data-id="${result.id}">Cite</button>
            </div>
        `;

        // Event listeners
        card.querySelector('.btn-save').addEventListener('click', (e) => {
            this.saveSource(result);
            const btn = e.target;
            btn.classList.add('saved');
            btn.innerHTML = '&#10003; Saved';
        });

        card.querySelector('.btn-analyze').addEventListener('click', () => {
            this.analyzeSource(result);
        });

        card.querySelector('.btn-cite').addEventListener('click', () => {
            this.showCitation(result);
        });

        return card;
    },

    // --- Save Source ---
    saveSource(source) {
        const sources = Store.getSources();
        if (sources.some(s => s.id === source.id)) {
            this.showToast('Source already saved', 'info');
            return;
        }
        
        const activeProject = Store.getActiveProject();
        sources.push({
            ...source,
            savedAt: new Date().toISOString(),
            projectId: activeProject || null,
            tags: [],
            notes: ''
        });
        Store.setSources(sources);
        this.showToast('Source saved to library', 'success');
    },

    // --- Analysis ---
    async analyzeSource(source) {
        this.switchView('analysis');
        const container = document.getElementById('analysis-content');
        container.innerHTML = '<div class="loading-spinner"><div class="spinner"></div></div><p style="text-align:center; color: var(--text-muted); margin-top: 12px;">Analyzing source and fetching detailed data...</p>';

        // Fetch additional data
        const fullTextData = await API.getFullText(source.doi);
        const analysis = Analyzer.analyze(source, fullTextData);
        
        this.renderAnalysis(source, analysis);
    },

    renderAnalysis(source, analysis) {
        const container = document.getElementById('analysis-content');
        const relevanceClass = analysis.relevance >= 75 ? 'relevance-high' : analysis.relevance >= 50 ? 'relevance-medium' : 'relevance-low';
        const relevanceText = analysis.relevance >= 75 ? 'High Relevance' : analysis.relevance >= 50 ? 'Medium Relevance' : 'Low Relevance';
        
        container.innerHTML = `
            <div class="analysis-header">
                <h2 class="analysis-title">${this.escapeHtml(source.title)}</h2>
                <div class="analysis-meta">
                    <span>${(source.authors || []).slice(0, 5).join(', ')}</span>
                    ${source.year ? `<span>${source.year}</span>` : ''}
                    ${source.venue ? `<span>${source.venue}</span>` : ''}
                    <span class="relevance-score ${relevanceClass}">${analysis.relevance}% — ${relevanceText}</span>
                </div>
            </div>

            <div class="analysis-section">
                <h3>Summary</h3>
                <p>${this.escapeHtml(analysis.summary)}</p>
            </div>

            <div class="analysis-section">
                <h3>Key Findings</h3>
                ${analysis.keyFindings.length > 0 ? `<ul>${analysis.keyFindings.map(f => `<li>${this.escapeHtml(f)}</li>`).join('')}</ul>` : '<p>No explicit findings extracted from available text.</p>'}
            </div>

            <div class="analysis-section">
                <h3>Methodology</h3>
                <ul>${analysis.methodology.map(m => `<li>${this.escapeHtml(m)}</li>`).join('')}</ul>
            </div>

            <div class="analysis-section">
                <h3>Strengths</h3>
                <ul>${analysis.strengths.map(s => `<li>${this.escapeHtml(s)}</li>`).join('')}</ul>
            </div>

            <div class="analysis-section">
                <h3>Limitations</h3>
                <ul>${analysis.limitations.map(l => `<li>${this.escapeHtml(l)}</li>`).join('')}</ul>
            </div>

            <div class="analysis-section">
                <h3>Recommendation</h3>
                <p><span class="relevance-score ${analysis.recommendation.level === 'high' ? 'relevance-high' : analysis.recommendation.level === 'medium' ? 'relevance-medium' : 'relevance-low'}">${analysis.recommendation.text}</span></p>
            </div>

            ${analysis.relatedWork.length > 0 ? `
            <div class="analysis-section">
                <h3>Referenced Works</h3>
                <ul>${analysis.relatedWork.map(r => `<li>${this.escapeHtml(r)}</li>`).join('')}</ul>
            </div>` : ''}

            ${analysis.citedBy.length > 0 ? `
            <div class="analysis-section">
                <h3>Cited By</h3>
                <ul>${analysis.citedBy.map(c => `<li>${this.escapeHtml(c)}</li>`).join('')}</ul>
            </div>` : ''}

            <div style="margin-top: 20px; display: flex; gap: 10px;">
                <button class="btn-primary" id="analysis-save-btn">Save to Library</button>
                ${source.url ? `<a href="${source.url}" target="_blank" class="btn-secondary" style="text-decoration:none;">View Original</a>` : ''}
            </div>
        `;

        // Bind save button
        const saveBtn = container.querySelector('#analysis-save-btn');
        if (saveBtn) {
            saveBtn.addEventListener('click', () => this.saveSource(source));
        }
    },


    // --- Citation ---
    showCitation(source) {
        const authors = (source.authors || []).join(', ');
        const year = source.year || 'n.d.';
        const title = source.title || 'Untitled';
        const venue = source.venue || '';
        const doi = source.doi || '';

        const citations = {
            apa: `${authors} (${year}). ${title}. ${venue}${doi ? '. https://doi.org/' + doi : ''}`,
            mla: `${(source.authors || [])[0] || 'Unknown'}${source.authors && source.authors.length > 1 ? ', et al' : ''}. "${title}." ${venue}, ${year}.`,
            chicago: `${authors}. "${title}." ${venue} (${year})${doi ? '. https://doi.org/' + doi : ''}.`,
            bibtex: `@article{${(source.id || 'source').replace(/[^a-zA-Z0-9]/g, '').slice(0, 20)},\n  author = {${authors}},\n  title = {${title}},\n  journal = {${venue}},\n  year = {${year}},\n  doi = {${doi}}\n}`
        };

        const modalContent = document.getElementById('modal-content');
        modalContent.innerHTML = `
            <div class="modal-header">
                <h2>Citation</h2>
                <button class="modal-close" id="citation-close-btn">&times;</button>
            </div>
            <div class="form-group">
                <label>APA 7th Edition</label>
                <div class="citation-block"><span class="citation-text">${this.escapeHtml(citations.apa)}</span><button class="copy-btn" data-format="apa">Copy</button></div>
            </div>
            <div class="form-group">
                <label>MLA 9th Edition</label>
                <div class="citation-block"><span class="citation-text">${this.escapeHtml(citations.mla)}</span><button class="copy-btn" data-format="mla">Copy</button></div>
            </div>
            <div class="form-group">
                <label>Chicago</label>
                <div class="citation-block"><span class="citation-text">${this.escapeHtml(citations.chicago)}</span><button class="copy-btn" data-format="chicago">Copy</button></div>
            </div>
            <div class="form-group">
                <label>BibTeX</label>
                <div class="citation-block"><span class="citation-text">${this.escapeHtml(citations.bibtex)}</span><button class="copy-btn" data-format="bibtex">Copy</button></div>
            </div>
        `;

        modalContent.querySelector('#citation-close-btn').addEventListener('click', () => this.closeModal());
        modalContent.querySelectorAll('.copy-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const format = btn.dataset.format;
                this.copyText(citations[format]);
            });
        });

        this.openModal();
    },

    // --- Library ---
    renderLibrary() {
        const container = document.getElementById('library-content');
        const sources = Store.getSources();
        const filterText = document.getElementById('library-search-input').value.toLowerCase();
        const tagFilter = document.getElementById('library-tag-filter').value;
        const projectFilter = document.getElementById('library-project-filter').value;

        let filtered = sources;
        if (filterText) {
            filtered = filtered.filter(s => 
                (s.title || '').toLowerCase().includes(filterText) ||
                (s.authors || []).join(' ').toLowerCase().includes(filterText)
            );
        }
        if (tagFilter) {
            filtered = filtered.filter(s => (s.tags || []).includes(tagFilter));
        }
        if (projectFilter) {
            filtered = filtered.filter(s => s.projectId === projectFilter);
        }

        if (filtered.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1">
                        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
                        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
                    </svg>
                    <h3>${sources.length === 0 ? 'No Saved Sources' : 'No matches'}</h3>
                    <p>${sources.length === 0 ? 'Save sources from the Discover tab to build your research library.' : 'Try adjusting your filters.'}</p>
                </div>`;
            return;
        }

        container.innerHTML = '';
        container.className = 'library-grid';
        filtered.forEach(source => {
            container.appendChild(this.createLibraryCard(source));
        });

        // Update tag filter options
        this.updateLibraryFilters();
    },


    createLibraryCard(source) {
        const card = document.createElement('div');
        card.className = 'library-card';
        
        card.innerHTML = `
            <div class="library-card-title">${this.escapeHtml(source.title)}</div>
            <div class="library-card-meta">
                ${(source.authors || []).slice(0, 2).join(', ')}${source.authors && source.authors.length > 2 ? ' et al.' : ''} &middot; ${source.year || 'n.d.'} &middot; ${source.citationCount || 0} citations
            </div>
            <div class="library-card-tags">
                ${(source.tags || []).map(t => `<span class="tag">${this.escapeHtml(t)}</span>`).join('')}
                <button class="btn-icon" title="Add tag" style="font-size:12px; padding: 2px 6px;" data-action="add-tag">+tag</button>
            </div>
            ${source.notes ? `<div class="library-card-note">"${this.escapeHtml(source.notes.substring(0, 100))}"</div>` : ''}
            <div class="library-card-actions">
                <button class="btn-secondary" data-action="analyze" style="font-size:11px; padding: 4px 8px;">Analyze</button>
                <button class="btn-secondary" data-action="note" style="font-size:11px; padding: 4px 8px;">Note</button>
                <button class="btn-danger" data-action="remove" style="font-size:11px; padding: 4px 8px;">Remove</button>
            </div>
        `;

        card.querySelector('[data-action="add-tag"]').addEventListener('click', () => this.addTagToSource(source.id));
        card.querySelector('[data-action="analyze"]').addEventListener('click', () => this.analyzeSource(source));
        card.querySelector('[data-action="note"]').addEventListener('click', () => this.addNoteToSource(source.id));
        card.querySelector('[data-action="remove"]').addEventListener('click', () => {
            this.removeSource(source.id);
            this.renderLibrary();
        });

        return card;
    },

    addTagToSource(sourceId) {
        const tag = prompt('Enter tag:');
        if (!tag) return;
        const sources = Store.getSources();
        const source = sources.find(s => s.id === sourceId);
        if (source) {
            source.tags = source.tags || [];
            if (!source.tags.includes(tag)) {
                source.tags.push(tag);
                Store.setSources(sources);
                this.renderLibrary();
                this.showToast('Tag added', 'success');
            }
        }
    },

    addNoteToSource(sourceId) {
        const sources = Store.getSources();
        const source = sources.find(s => s.id === sourceId);
        if (!source) return;
        
        const note = prompt('Add a note about this source:', source.notes || '');
        if (note !== null) {
            source.notes = note;
            Store.setSources(sources);
            this.renderLibrary();
            this.showToast('Note updated', 'success');
        }
    },

    removeSource(sourceId) {
        const sources = Store.getSources().filter(s => s.id !== sourceId);
        Store.setSources(sources);
        this.showToast('Source removed', 'info');
    },

    updateLibraryFilters() {
        const sources = Store.getSources();
        const allTags = [...new Set(sources.flatMap(s => s.tags || []))];
        const tagSelect = document.getElementById('library-tag-filter');
        const currentVal = tagSelect.value;
        tagSelect.innerHTML = '<option value="">All Tags</option>' + 
            allTags.map(t => `<option value="${t}" ${t === currentVal ? 'selected' : ''}>${t}</option>`).join('');
        
        const projects = Store.getProjects();
        const projectSelect = document.getElementById('library-project-filter');
        const currentProject = projectSelect.value;
        projectSelect.innerHTML = '<option value="">All Projects</option>' +
            projects.map(p => `<option value="${p.id}" ${p.id === currentProject ? 'selected' : ''}>${p.name}</option>`).join('');
    },


    // --- Projects ---
    bindProjects() {
        document.getElementById('new-project-btn').addEventListener('click', () => this.showNewProjectModal());
        document.getElementById('active-project-select').addEventListener('change', (e) => {
            Store.setActiveProject(e.target.value || null);
            this.renderStoryboard();
        });

        // Library filter binds
        document.getElementById('library-search-input').addEventListener('input', () => this.renderLibrary());
        document.getElementById('library-tag-filter').addEventListener('change', () => this.renderLibrary());
        document.getElementById('library-project-filter').addEventListener('change', () => this.renderLibrary());
    },

    showNewProjectModal() {
        const modalContent = document.getElementById('modal-content');
        modalContent.innerHTML = `
            <div class="modal-header">
                <h2>New Research Project</h2>
                <button class="modal-close" id="modal-close-btn">&times;</button>
            </div>
            <div class="form-group">
                <label>Project Name</label>
                <input type="text" id="project-name-input" placeholder="e.g., Climate Change Impact on Coastal Ecosystems">
            </div>
            <div class="form-group">
                <label>Description</label>
                <textarea id="project-desc-input" placeholder="Brief description of your research focus..."></textarea>
            </div>
            <div class="form-group">
                <label>Research Question (optional)</label>
                <input type="text" id="project-question-input" placeholder="e.g., How does rising sea levels affect biodiversity?">
            </div>
            <div class="form-actions">
                <button class="btn-secondary" id="modal-cancel-btn">Cancel</button>
                <button class="btn-primary" id="modal-create-btn">Create Project</button>
            </div>
        `;
        modalContent.querySelector('#modal-close-btn').addEventListener('click', () => this.closeModal());
        modalContent.querySelector('#modal-cancel-btn').addEventListener('click', () => this.closeModal());
        modalContent.querySelector('#modal-create-btn').addEventListener('click', () => this.createProject());
        this.openModal();
        document.getElementById('project-name-input').focus();
    },

    createProject() {
        const name = document.getElementById('project-name-input').value.trim();
        const description = document.getElementById('project-desc-input').value.trim();
        const question = document.getElementById('project-question-input').value.trim();

        if (!name) {
            this.showToast('Please enter a project name', 'error');
            return;
        }

        const projects = Store.getProjects();
        const project = {
            id: 'proj_' + Date.now(),
            name,
            description,
            researchQuestion: question,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        projects.push(project);
        Store.setProjects(projects);
        Store.setActiveProject(project.id);
        
        this.closeModal();
        this.renderProjects();
        this.renderProjectSelector();
        this.showToast('Project created', 'success');
    },

    renderProjects() {
        const container = document.getElementById('projects-list');
        const projects = Store.getProjects();
        const sources = Store.getSources();

        if (projects.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1">
                        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
                    </svg>
                    <h3>No Projects Yet</h3>
                    <p>Create a project to organize your research sources and build your thesis.</p>
                </div>`;
            return;
        }

        container.innerHTML = '';
        container.className = 'projects-grid';
        projects.forEach(project => {
            const projectSources = sources.filter(s => s.projectId === project.id);
            const storyboard = Store.getStoryboard(project.id);
            
            const card = document.createElement('div');
            card.className = 'project-card';
            card.innerHTML = `
                <div class="project-card-header">
                    <h3>${this.escapeHtml(project.name)}</h3>
                    <button class="btn-icon btn-danger" data-action="delete" title="Delete project" style="font-size:11px;">&#10005;</button>
                </div>
                <p class="project-card-desc">${this.escapeHtml(project.description || 'No description')}</p>
                ${project.researchQuestion ? `<p style="font-size: 12px; color: var(--accent); margin-bottom: 10px; font-style: italic;">Q: ${this.escapeHtml(project.researchQuestion)}</p>` : ''}
                <div class="project-card-stats">
                    <span>${projectSources.length} sources</span>
                    <span>${storyboard.length} sections</span>
                    <span>Created ${new Date(project.createdAt).toLocaleDateString()}</span>
                </div>
            `;

            card.querySelector('[data-action="delete"]').addEventListener('click', (e) => {
                e.stopPropagation();
                if (confirm('Delete this project? Sources will remain in your library.')) {
                    this.deleteProject(project.id);
                }
            });

            card.addEventListener('click', () => {
                Store.setActiveProject(project.id);
                this.renderProjectSelector();
                this.switchView('storyboard');
            });

            container.appendChild(card);
        });
    },

    deleteProject(projectId) {
        const projects = Store.getProjects().filter(p => p.id !== projectId);
        Store.setProjects(projects);
        if (Store.getActiveProject() === projectId) {
            Store.setActiveProject(null);
        }
        this.renderProjects();
        this.renderProjectSelector();
        this.showToast('Project deleted', 'info');
    },

    renderProjectSelector() {
        const select = document.getElementById('active-project-select');
        const projects = Store.getProjects();
        const activeId = Store.getActiveProject();
        
        select.innerHTML = '<option value="">No project selected</option>' +
            projects.map(p => `<option value="${p.id}" ${p.id === activeId ? 'selected' : ''}>${p.name}</option>`).join('');
    },

    loadActiveProject() {
        this.renderProjectSelector();
    },


    // --- Storyboard ---
    bindStoryboard() {
        document.getElementById('add-section-btn').addEventListener('click', () => this.addStoryboardSection());
        document.getElementById('export-outline-btn').addEventListener('click', () => this.exportOutline());
        document.getElementById('generate-structure-btn').addEventListener('click', () => this.generateStructure());
    },

    renderStoryboard() {
        const container = document.getElementById('storyboard-content');
        const activeProject = Store.getActiveProject();

        if (!activeProject) {
            container.innerHTML = `
                <div class="empty-state">
                    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1">
                        <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/>
                        <rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>
                    </svg>
                    <h3>Select a Project</h3>
                    <p>Choose a project from the sidebar dropdown or create one in the Projects tab to start building your paper structure.</p>
                </div>`;
            return;
        }

        const sections = Store.getStoryboard(activeProject);
        const project = Store.getProjects().find(p => p.id === activeProject);

        if (sections.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1">
                        <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/>
                        <rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>
                    </svg>
                    <h3>Build Your Paper Structure</h3>
                    <p>Add sections to start structuring "${project ? project.name : 'your project'}". Use "Auto-Generate Structure" for a suggested outline, or add sections manually.</p>
                </div>`;
            return;
        }

        container.innerHTML = '';
        container.className = 'storyboard-container';
        
        sections.forEach((section, index) => {
            container.appendChild(this.createStoryboardSection(section, index, activeProject));
        });
    },

    createStoryboardSection(section, index, projectId) {
        const el = document.createElement('div');
        el.className = 'storyboard-section';
        el.draggable = true;
        el.dataset.index = index;

        const sources = Store.getSources().filter(s => s.projectId === projectId);
        const linkedSources = (section.sourceIds || []).map(id => sources.find(s => s.id === id)).filter(Boolean);

        el.innerHTML = `
            <div class="section-header">
                <span class="drag-handle" title="Drag to reorder">&#9776;</span>
                <input type="text" class="section-title-input" value="${this.escapeHtml(section.title)}" placeholder="Section title..." data-field="title">
                <span style="font-size: 12px; color: var(--text-muted);">${index + 1}</span>
            </div>
            <textarea class="section-content-input" placeholder="Write your notes, arguments, or outline for this section..." data-field="content">${this.escapeHtml(section.content || '')}</textarea>
            <div class="section-sources">
                <div class="section-sources-label">Linked Sources</div>
                ${linkedSources.map(s => `
                    <div class="section-source-item">
                        <span>${this.escapeHtml(s.title.substring(0, 60))}${s.title.length > 60 ? '...' : ''}</span>
                        <span class="remove-source" data-source-id="${s.id}" title="Unlink source">&times;</span>
                    </div>
                `).join('')}
                <div class="source-link-dropdown">
                    <select data-action="link-source">
                        <option value="">+ Link a source...</option>
                        ${sources.filter(s => !(section.sourceIds || []).includes(s.id)).map(s => 
                            `<option value="${s.id}">${s.title.substring(0, 50)}</option>`
                        ).join('')}
                    </select>
                </div>
            </div>
            <div class="section-actions">
                <button class="btn-icon" data-action="move-up" title="Move up">&#9650;</button>
                <button class="btn-icon" data-action="move-down" title="Move down">&#9660;</button>
                <button class="btn-icon" data-action="delete" title="Delete section" style="color: var(--error);">&#10005;</button>
            </div>
        `;

        // Event listeners
        el.querySelector('[data-field="title"]').addEventListener('input', (e) => {
            this.updateSection(projectId, index, 'title', e.target.value);
        });
        el.querySelector('[data-field="content"]').addEventListener('input', (e) => {
            this.updateSection(projectId, index, 'content', e.target.value);
        });
        el.querySelector('[data-action="link-source"]').addEventListener('change', (e) => {
            if (e.target.value) {
                this.linkSourceToSection(projectId, index, e.target.value);
            }
        });
        el.querySelectorAll('.remove-source').forEach(btn => {
            btn.addEventListener('click', () => {
                this.unlinkSourceFromSection(projectId, index, btn.dataset.sourceId);
            });
        });
        el.querySelector('[data-action="move-up"]').addEventListener('click', () => this.moveSectionUp(projectId, index));
        el.querySelector('[data-action="move-down"]').addEventListener('click', () => this.moveSectionDown(projectId, index));
        el.querySelector('[data-action="delete"]').addEventListener('click', () => {
            if (confirm('Delete this section?')) this.deleteSection(projectId, index);
        });

        // Drag and drop
        el.addEventListener('dragstart', (e) => {
            el.classList.add('dragging');
            e.dataTransfer.setData('text/plain', index.toString());
        });
        el.addEventListener('dragend', () => el.classList.remove('dragging'));
        el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('drag-over'); });
        el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
        el.addEventListener('drop', (e) => {
            e.preventDefault();
            el.classList.remove('drag-over');
            const fromIndex = parseInt(e.dataTransfer.getData('text/plain'));
            const toIndex = index;
            if (fromIndex !== toIndex) {
                this.reorderSections(projectId, fromIndex, toIndex);
            }
        });

        return el;
    },


    addStoryboardSection() {
        const projectId = Store.getActiveProject();
        if (!projectId) {
            this.showToast('Please select a project first', 'error');
            return;
        }
        const sections = Store.getStoryboard(projectId);
        sections.push({
            id: 'sec_' + Date.now(),
            title: '',
            content: '',
            sourceIds: []
        });
        Store.setStoryboard(projectId, sections);
        this.renderStoryboard();
    },

    updateSection(projectId, index, field, value) {
        const sections = Store.getStoryboard(projectId);
        if (sections[index]) {
            sections[index][field] = value;
            Store.setStoryboard(projectId, sections);
        }
    },

    linkSourceToSection(projectId, index, sourceId) {
        const sections = Store.getStoryboard(projectId);
        if (sections[index]) {
            sections[index].sourceIds = sections[index].sourceIds || [];
            if (!sections[index].sourceIds.includes(sourceId)) {
                sections[index].sourceIds.push(sourceId);
                Store.setStoryboard(projectId, sections);
                this.renderStoryboard();
            }
        }
    },

    unlinkSourceFromSection(projectId, index, sourceId) {
        const sections = Store.getStoryboard(projectId);
        if (sections[index]) {
            sections[index].sourceIds = (sections[index].sourceIds || []).filter(id => id !== sourceId);
            Store.setStoryboard(projectId, sections);
            this.renderStoryboard();
        }
    },

    moveSectionUp(projectId, index) {
        if (index === 0) return;
        const sections = Store.getStoryboard(projectId);
        [sections[index - 1], sections[index]] = [sections[index], sections[index - 1]];
        Store.setStoryboard(projectId, sections);
        this.renderStoryboard();
    },

    moveSectionDown(projectId, index) {
        const sections = Store.getStoryboard(projectId);
        if (index >= sections.length - 1) return;
        [sections[index], sections[index + 1]] = [sections[index + 1], sections[index]];
        Store.setStoryboard(projectId, sections);
        this.renderStoryboard();
    },

    reorderSections(projectId, fromIndex, toIndex) {
        const sections = Store.getStoryboard(projectId);
        const [moved] = sections.splice(fromIndex, 1);
        sections.splice(toIndex, 0, moved);
        Store.setStoryboard(projectId, sections);
        this.renderStoryboard();
    },

    deleteSection(projectId, index) {
        const sections = Store.getStoryboard(projectId);
        sections.splice(index, 1);
        Store.setStoryboard(projectId, sections);
        this.renderStoryboard();
        this.showToast('Section deleted', 'info');
    },

    generateStructure() {
        const projectId = Store.getActiveProject();
        if (!projectId) {
            this.showToast('Please select a project first', 'error');
            return;
        }

        const project = Store.getProjects().find(p => p.id === projectId);
        const sections = Store.getStoryboard(projectId);
        
        if (sections.length > 0) {
            if (!confirm('This will add a standard research paper structure. Existing sections will be kept. Continue?')) return;
        }

        const template = [
            { title: 'Abstract', content: 'Brief summary of the research question, methodology, key findings, and conclusions. (150-300 words)' },
            { title: 'Introduction', content: 'Background context, problem statement, research question/hypothesis, significance of study, and paper overview.' },
            { title: 'Literature Review', content: 'Survey of existing research, identification of gaps, theoretical framework, and how this work contributes to the field.' },
            { title: 'Methodology', content: 'Research design, data collection methods, sample/population, variables, instruments, and procedures.' },
            { title: 'Results', content: 'Presentation of findings, data analysis, statistical results, tables/figures descriptions.' },
            { title: 'Discussion', content: 'Interpretation of results, comparison with existing literature, implications, and explanations for findings.' },
            { title: 'Conclusion', content: 'Summary of key findings, contributions to the field, limitations, and recommendations for future research.' },
            { title: 'References', content: 'Complete list of all cited works in the appropriate format.' }
        ];

        const newSections = template.map(t => ({
            id: 'sec_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
            title: t.title,
            content: t.content + (project.researchQuestion ? `\n\nResearch Question: ${project.researchQuestion}` : ''),
            sourceIds: []
        }));

        Store.setStoryboard(projectId, [...sections, ...newSections]);
        this.renderStoryboard();
        this.showToast('Paper structure generated', 'success');
    },


    exportOutline() {
        const projectId = Store.getActiveProject();
        if (!projectId) {
            this.showToast('Please select a project first', 'error');
            return;
        }

        const project = Store.getProjects().find(p => p.id === projectId);
        const sections = Store.getStoryboard(projectId);
        const sources = Store.getSources().filter(s => s.projectId === projectId);

        if (sections.length === 0) {
            this.showToast('No sections to export', 'error');
            return;
        }

        let outline = `# ${project.name}\n`;
        if (project.researchQuestion) {
            outline += `\nResearch Question: ${project.researchQuestion}\n`;
        }
        outline += `\nGenerated: ${new Date().toLocaleDateString()}\n\n---\n\n`;

        sections.forEach((section, index) => {
            outline += `## ${index + 1}. ${section.title || 'Untitled Section'}\n\n`;
            if (section.content) {
                outline += `${section.content}\n\n`;
            }
            const linked = (section.sourceIds || []).map(id => sources.find(s => s.id === id)).filter(Boolean);
            if (linked.length > 0) {
                outline += `### Sources:\n`;
                linked.forEach(s => {
                    outline += `- ${s.authors ? s.authors[0] : 'Unknown'} (${s.year || 'n.d.'}). ${s.title}. ${s.venue || ''}\n`;
                });
                outline += '\n';
            }
            outline += '---\n\n';
        });

        // Download as file
        const blob = new Blob([outline], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${project.name.replace(/[^a-zA-Z0-9]/g, '_')}_outline.md`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        this.showToast('Outline exported as Markdown', 'success');
    },

    // --- Modal ---
    bindModal() {
        document.getElementById('modal-overlay').addEventListener('click', (e) => {
            if (e.target === e.currentTarget) this.closeModal();
        });
    },

    openModal() {
        document.getElementById('modal-overlay').classList.remove('hidden');
    },

    closeModal() {
        document.getElementById('modal-overlay').classList.add('hidden');
    },

    // --- Toast Notifications ---
    showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        container.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(100%)';
            toast.style.transition = '0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    },

    // --- Utilities ---
    escapeHtml(str) {
        if (!str) return '';
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    },

    copyText(text) {
        navigator.clipboard.writeText(text).then(() => {
            this.showToast('Copied to clipboard', 'success');
        }).catch(() => {
            // Fallback for older browsers
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            this.showToast('Copied to clipboard', 'success');
        });
    }
};

// Make UI globally accessible for inline handlers
window.UI = UI;

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', () => UI.init());

})();
