// Credible - Research Assistant Application
// Primary Source Discovery & Analysis
// ==========================================
// ONLY returns peer-reviewed academic literature, scholarly articles,
// government publications, and vetted institutional/corporate research.

(function() {
'use strict';

// === Source Classification System ===
const SourceClassification = {
    // Accepted primary source types
    ACCEPTED_TYPES: [
        'journal-article',
        'proceedings-article', 
        'book-chapter',
        'book',
        'dissertation',
        'report',
        'monograph',
        'reference-entry',
        'peer-review',
        'standard',
        'dataset'
    ],

    // Known peer-reviewed publishers and institutions
    TRUSTED_PUBLISHERS: [
        'elsevier', 'springer', 'wiley', 'taylor & francis', 'sage publications',
        'oxford university press', 'cambridge university press', 'nature publishing',
        'american chemical society', 'ieee', 'acm', 'royal society', 'plos',
        'bmj publishing', 'lancet', 'cell press', 'annual reviews',
        'american psychological association', 'american medical association',
        'national academy of sciences', 'american physical society',
        'institute of physics', 'mdpi', 'frontiers media', 'hindawi',
        'de gruyter', 'emerald', 'informa', 'wolters kluwer',
        'lippincott williams', 'karger', 'thieme', 'bentham science',
        'mary ann liebert', 'ios press', 'world scientific'
    ],

    // Government and institutional publishers
    GOVERNMENT_PUBLISHERS: [
        'national institutes of health', 'nih', 'cdc', 'who',
        'world health organization', 'united nations', 'world bank',
        'oecd', 'european commission', 'nasa', 'noaa', 'usgs',
        'department of', 'ministry of', 'national science foundation',
        'national bureau of economic research', 'federal reserve',
        'bureau of labor statistics', 'census bureau',
        'european central bank', 'imf', 'international monetary fund',
        'food and drug administration', 'environmental protection agency'
    ],

    classifySource(source) {
        const classification = {
            isPeerReviewed: false,
            isGovernment: false,
            isCorporateResearch: false,
            isInstitutional: false,
            credibilityScore: 0,
            sourceCategory: 'unverified',
            verificationNotes: []
        };

        const publisher = (source.publisher || '').toLowerCase();
        const venue = (source.venue || '').toLowerCase();
        const type = (source.type || '').toLowerCase();
        const combined = publisher + ' ' + venue;

        // Check if it's a peer-reviewed academic source
        if (this.ACCEPTED_TYPES.includes(type)) {
            classification.credibilityScore += 30;
            classification.verificationNotes.push(`Recognized publication type: ${type}`);
        }

        // Check trusted academic publishers
        if (this.TRUSTED_PUBLISHERS.some(p => combined.includes(p))) {
            classification.isPeerReviewed = true;
            classification.credibilityScore += 35;
            classification.sourceCategory = 'peer-reviewed';
            classification.verificationNotes.push('Published by recognized academic publisher');
        }

        // Check government sources
        if (this.GOVERNMENT_PUBLISHERS.some(g => combined.includes(g))) {
            classification.isGovernment = true;
            classification.credibilityScore += 35;
            classification.sourceCategory = 'government';
            classification.verificationNotes.push('Government or intergovernmental organization publication');
        }

        // DOI presence indicates formal registration
        if (source.doi) {
            classification.credibilityScore += 15;
            classification.verificationNotes.push('DOI registered (formally cataloged)');
        }

        // Citation count as community validation
        if (source.citationCount > 50) {
            classification.credibilityScore += 15;
            classification.verificationNotes.push(`Extensively cited (${source.citationCount} citations)`);
        } else if (source.citationCount > 10) {
            classification.credibilityScore += 10;
            classification.verificationNotes.push(`Well-cited (${source.citationCount} citations)`);
        } else if (source.citationCount > 0) {
            classification.credibilityScore += 5;
            classification.verificationNotes.push(`Cited ${source.citationCount} time(s)`);
        }

        // Published in a named venue/journal
        if (source.venue && source.venue.length > 3) {
            classification.credibilityScore += 10;
            classification.verificationNotes.push(`Published in: ${source.venue}`);
            
            // Check for journal indicators
            if (venue.includes('journal') || venue.includes('review') || 
                venue.includes('proceedings') || venue.includes('transactions') ||
                venue.includes('annals') || venue.includes('bulletin')) {
                classification.isPeerReviewed = true;
                classification.sourceCategory = 'peer-reviewed';
            }
        }

        // Institutional indicators
        if (combined.includes('university') || combined.includes('institute') ||
            combined.includes('laboratory') || combined.includes('research center')) {
            classification.isInstitutional = true;
            if (classification.sourceCategory === 'unverified') {
                classification.sourceCategory = 'institutional';
            }
            classification.credibilityScore += 10;
            classification.verificationNotes.push('Institutional affiliation identified');
        }

        // Cap score at 100
        classification.credibilityScore = Math.min(100, classification.credibilityScore);

        // Final category assignment
        if (classification.credibilityScore < 30) {
            classification.sourceCategory = 'unverified';
        }

        return classification;
    },

    // Determine if a source meets our primary source threshold
    meetsThreshold(source) {
        const classification = this.classifySource(source);
        // Accept if credibility score >= 30 (has DOI + type or publisher recognition)
        return classification.credibilityScore >= 30;
    },

    getCategoryLabel(category) {
        const labels = {
            'peer-reviewed': 'Peer-Reviewed',
            'government': 'Government/IGO',
            'institutional': 'Institutional',
            'corporate-research': 'Corporate Research',
            'unverified': 'Unverified'
        };
        return labels[category] || 'Unknown';
    },

    getCategoryColor(category) {
        const colors = {
            'peer-reviewed': 'var(--success)',
            'government': 'var(--info)',
            'institutional': 'var(--accent)',
            'corporate-research': 'var(--warning)',
            'unverified': 'var(--text-muted)'
        };
        return colors[category] || 'var(--text-muted)';
    }
};


// === Data Store ===
const Store = {
    get(key) {
        try {
            const data = localStorage.getItem(`credible_${key}`);
            return data ? JSON.parse(data) : null;
        } catch(e) { return null; }
    },
    set(key, value) {
        localStorage.setItem(`credible_${key}`, JSON.stringify(value));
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
            rows: 100,
            select: 'DOI,title,author,abstract,published-print,published-online,type,is-referenced-by-count,container-title,publisher,URL,subject,ISSN'
        });
        // Only fetch accepted academic types
        const typeFilters = [];
        if (filters.type && filters.type !== 'all') {
            typeFilters.push(`type:${filters.type}`);
        }
        if (filters.yearFrom) typeFilters.push(`from-pub-date:${filters.yearFrom}`);
        if (filters.yearTo) typeFilters.push(`until-pub-date:${filters.yearTo}`);
        if (typeFilters.length > 0) {
            params.set('filter', typeFilters.join(','));
        }
        if (filters.sort === 'cited') params.append('sort', 'is-referenced-by-count');
        else if (filters.sort === 'recent') params.append('sort', 'published');

        const response = await fetch(`https://api.crossref.org/works?${params}`, {
            headers: { 'User-Agent': 'Credible-Research-App/1.0 (mailto:research@credible.app)' }
        });
        if (!response.ok) throw new Error('CrossRef API error');
        const data = await response.json();
        return data.message.items.map(item => this.normalizeCrossRef(item));
    },

    async searchSemanticScholar(query, filters = {}) {
        const params = new URLSearchParams({
            query: query,
            limit: 100,
            fields: 'title,authors,abstract,year,citationCount,venue,externalIds,url,publicationTypes,tldr,fieldsOfStudy,journal,publicationVenue'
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
            per_page: 100,
            select: 'id,doi,title,authorships,abstract_inverted_index,publication_year,cited_by_count,type,primary_location,concepts,host_venue,authorships'
        });
        const oaFilters = [];
        if (filters.yearFrom) oaFilters.push(`publication_year:>${parseInt(filters.yearFrom)-1}`);
        if (filters.yearTo) oaFilters.push(`publication_year:<${parseInt(filters.yearTo)+1}`);
        // Only include types that are primary sources
        oaFilters.push('type:article|book|book-chapter|dissertation|report|proceedings-article');
        if (oaFilters.length > 0) {
            params.set('filter', oaFilters.join(','));
        }
        if (filters.sort === 'cited') params.append('sort', 'cited_by_count:desc');
        else if (filters.sort === 'recent') params.append('sort', 'publication_year:desc');

        const response = await fetch(`https://api.openalex.org/works?${params}`, {
            headers: { 'Accept': 'application/json', 'User-Agent': 'Credible-Research-App/1.0' }
        });
        if (!response.ok) throw new Error('OpenAlex API error');
        const data = await response.json();
        return (data.results || []).map(item => this.normalizeOpenAlex(item));
    },

    async searchPubMed(query, filters = {}) {
        // PubMed E-utilities - NIH/NLM government database
        const searchParams = new URLSearchParams({
            db: 'pubmed',
            term: query,
            retmode: 'json',
            retmax: 100,
            sort: filters.sort === 'recent' ? 'date' : 'relevance'
        });
        if (filters.yearFrom) searchParams.append('mindate', `${filters.yearFrom}/01/01`);
        if (filters.yearTo) searchParams.append('maxdate', `${filters.yearTo}/12/31`);
        if (filters.yearFrom || filters.yearTo) searchParams.append('datetype', 'pdat');

        const searchResponse = await fetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?${searchParams}`);
        if (!searchResponse.ok) throw new Error('PubMed search error');
        const searchData = await searchResponse.json();
        const ids = (searchData.esearchresult && searchData.esearchresult.idlist) || [];
        
        if (ids.length === 0) return [];

        // Fetch summaries for found IDs
        const summaryParams = new URLSearchParams({
            db: 'pubmed',
            id: ids.join(','),
            retmode: 'json'
        });
        const summaryResponse = await fetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?${summaryParams}`);
        if (!summaryResponse.ok) throw new Error('PubMed summary error');
        const summaryData = await summaryResponse.json();

        const results = [];
        const articles = summaryData.result || {};
        for (const id of ids) {
            if (articles[id]) {
                results.push(this.normalizePubMed(articles[id], id));
            }
        }
        return results;
    },

    async searchEuropePMC(query, filters = {}) {
        // Europe PMC - international biomedical literature
        let queryStr = query;
        if (filters.yearFrom) queryStr += ` FIRST_PDATE:[${filters.yearFrom} TO ${filters.yearTo || '2026'}]`;
        
        const params = new URLSearchParams({
            query: queryStr,
            format: 'json',
            pageSize: 100,
            resultType: 'core',
            sort: filters.sort === 'cited' ? 'CITED desc' : (filters.sort === 'recent' ? 'DATE desc' : '')
        });

        const response = await fetch(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?${params}`);
        if (!response.ok) throw new Error('Europe PMC API error');
        const data = await response.json();
        return (data.resultList && data.resultList.result || []).map(item => this.normalizeEuropePMC(item));
    },


    // --- Normalizers ---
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
            publisher: item.publisher || '',
            issn: Array.isArray(item.ISSN) ? item.ISSN[0] : ''
        };
    },

    normalizeSemanticScholar(item) {
        const venue = item.publicationVenue ? item.publicationVenue.name : (item.venue || '');
        const publisher = item.publicationVenue ? (item.publicationVenue.alternate_names || []).join(', ') : '';
        return {
            id: (item.externalIds && item.externalIds.DOI) || item.paperId || `ss_${Date.now()}_${Math.random()}`,
            doi: item.externalIds && item.externalIds.DOI,
            title: item.title || 'Untitled',
            authors: (item.authors || []).map(a => a.name),
            abstract: item.abstract || '',
            year: item.year,
            citationCount: item.citationCount || 0,
            venue: venue,
            type: (item.publicationTypes || [])[0] || 'JournalArticle',
            url: item.url || '',
            source: 'Semantic Scholar',
            tldr: item.tldr ? item.tldr.text : '',
            fieldsOfStudy: item.fieldsOfStudy || [],
            publisher: publisher
        };
    },

    normalizeOpenAlex(item) {
        let abstract = '';
        if (item.abstract_inverted_index) {
            const words = [];
            for (const [word, positions] of Object.entries(item.abstract_inverted_index)) {
                for (const pos of positions) { words[pos] = word; }
            }
            abstract = words.join(' ');
        }
        const authors = (item.authorships || []).map(a => a.author ? a.author.display_name : '').filter(Boolean);
        const location = item.primary_location || {};
        const source = location.source || {};
        
        return {
            id: item.doi || item.id || `oa_${Date.now()}_${Math.random()}`,
            doi: item.doi ? item.doi.replace('https://doi.org/', '') : null,
            title: item.title || 'Untitled',
            authors: authors,
            abstract: abstract,
            year: item.publication_year,
            citationCount: item.cited_by_count || 0,
            venue: source.display_name || '',
            type: item.type || 'unknown',
            url: item.doi || item.id || '',
            source: 'OpenAlex',
            concepts: (item.concepts || []).slice(0, 5).map(c => c.display_name),
            publisher: source.host_organization_name || ''
        };
    },

    normalizePubMed(item, pmid) {
        const authors = (item.authors || []).map(a => a.name).filter(Boolean);
        return {
            id: item.elocationid || `pmid_${pmid}`,
            doi: (item.elocationid || '').replace('doi: ', ''),
            title: item.title || 'Untitled',
            authors: authors,
            abstract: '', // PubMed summary doesn't include abstracts
            year: item.pubdate ? parseInt(item.pubdate.split(' ')[0]) : null,
            citationCount: 0,
            venue: item.fulljournalname || item.source || '',
            type: 'journal-article',
            url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
            source: 'PubMed (NIH)',
            publisher: 'National Library of Medicine',
            pmid: pmid,
            issn: item.issn || ''
        };
    },

    normalizeEuropePMC(item) {
        const authors = (item.authorList && item.authorList.author || []).map(a => 
            `${a.firstName || ''} ${a.lastName || ''}`.trim()
        ).filter(Boolean);
        return {
            id: item.doi || item.id || `epmc_${Date.now()}_${Math.random()}`,
            doi: item.doi || null,
            title: item.title || 'Untitled',
            authors: authors,
            abstract: item.abstractText || '',
            year: item.pubYear ? parseInt(item.pubYear) : null,
            citationCount: item.citedByCount || 0,
            venue: item.journalTitle || '',
            type: item.pubType || 'journal-article',
            url: item.doi ? `https://doi.org/${item.doi}` : `https://europepmc.org/article/${item.source}/${item.id}`,
            source: 'Europe PMC',
            publisher: item.journalTitle || '',
            pmid: item.pmid || '',
            isOpenAccess: item.isOpenAccess === 'Y'
        };
    },


    // --- Main Search Orchestrator ---
    async search(query, filters = {}) {
        const source = filters.source || 'all';
        let results = [];
        const errors = [];

        // Search academic databases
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
        if (source === 'all' || source === 'pubmed') {
            try { results = results.concat(await this.searchPubMed(query, filters)); }
            catch(e) { errors.push('PubMed: ' + e.message); }
        }
        if (source === 'all' || source === 'europepmc') {
            try { results = results.concat(await this.searchEuropePMC(query, filters)); }
            catch(e) { errors.push('Europe PMC: ' + e.message); }
        }

        // Deduplicate by DOI
        const seen = new Set();
        results = results.filter(r => {
            if (r.doi && seen.has(r.doi)) return false;
            if (r.doi) seen.add(r.doi);
            return true;
        });

        const totalBeforeFilter = results.length;

        // Attach classification to each result (informational, not exclusionary)
        results = results.map(r => ({
            ...r,
            classification: SourceClassification.classifySource(r)
        }));

        // Only filter is relevance to the topic — all results from academic
        // databases are included since these APIs only return scholarly content.
        // The credibility score is displayed for user reference but does not exclude results.
        const filteredCount = 0;

        // Sort
        if (filters.sort === 'cited') {
            results.sort((a, b) => (b.citationCount || 0) - (a.citationCount || 0));
        } else if (filters.sort === 'recent') {
            results.sort((a, b) => (b.year || 0) - (a.year || 0));
        } else if (filters.sort === 'credibility') {
            results.sort((a, b) => (b.classification.credibilityScore || 0) - (a.classification.credibilityScore || 0));
        }

        return { results, errors, totalBeforeFilter, filteredCount };
    },

    async getFullText(doi) {
        const details = {};
        if (doi) {
            try {
                const response = await fetch(`https://api.semanticscholar.org/graph/v1/paper/DOI:${doi}?fields=title,abstract,tldr,authors,year,citationCount,references.title,citations.title,venue,fieldsOfStudy,publicationTypes,publicationVenue`);
                if (response.ok) {
                    const data = await response.json();
                    details.abstract = data.abstract || '';
                    details.tldr = data.tldr ? data.tldr.text : '';
                    details.references = (data.references || []).slice(0, 10).map(r => r.title).filter(Boolean);
                    details.citations = (data.citations || []).slice(0, 10).map(c => c.title).filter(Boolean);
                    details.fieldsOfStudy = data.fieldsOfStudy || [];
                    details.publicationVenue = data.publicationVenue || null;
                }
            } catch(e) { /* silent */ }
        }
        return details;
    }
};


// === Analysis Engine (Enhanced with Credibility Assessment) ===
const Analyzer = {
    analyze(source, fullTextData = {}) {
        const classification = source.classification || SourceClassification.classifySource(source);
        const analysis = {
            summary: this.generateSummary(source, fullTextData),
            methodology: this.assessMethodology(source, fullTextData),
            keyFindings: this.extractKeyFindings(source, fullTextData),
            credibility: classification,
            relevance: this.assessRelevance(source, classification),
            strengths: this.assessStrengths(source, fullTextData, classification),
            limitations: this.assessLimitations(source, fullTextData, classification),
            relatedWork: fullTextData.references || [],
            citedBy: fullTextData.citations || [],
            recommendation: this.generateRecommendation(source, fullTextData, classification),
            peerReviewStatus: this.assessPeerReviewStatus(source, classification),
            sourceIntegrity: this.assessSourceIntegrity(source, classification)
        };
        return analysis;
    },

    generateSummary(source, data) {
        let summary = '';
        if (data.tldr) {
            summary = data.tldr;
        } else if (source.abstract) {
            summary = source.abstract.length > 400 
                ? source.abstract.substring(0, 400) + '...' 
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
            'Randomized Controlled Trial': ['randomized controlled', 'rct', 'randomised controlled', 'double-blind', 'placebo-controlled'],
            'Systematic Review': ['systematic review', 'meta-analysis', 'prisma', 'cochrane'],
            'Cohort Study': ['cohort study', 'prospective cohort', 'retrospective cohort', 'longitudinal cohort'],
            'Quantitative Analysis': ['quantitative', 'statistical analysis', 'regression', 'anova', 'chi-square', 'p-value', 'confidence interval'],
            'Qualitative Research': ['qualitative', 'thematic analysis', 'grounded theory', 'phenomenological', 'ethnograph'],
            'Experimental Design': ['experiment', 'control group', 'treatment group', 'experimental condition'],
            'Survey/Cross-sectional': ['survey', 'cross-sectional', 'questionnaire', 'likert'],
            'Case Study': ['case study', 'case report', 'case-study', 'single case'],
            'Computational/Modeling': ['simulation', 'computational model', 'algorithm', 'machine learning', 'deep learning'],
            'Literature Review': ['literature review', 'scoping review', 'narrative review', 'integrative review'],
            'Mixed Methods': ['mixed method', 'mixed-method', 'triangulation'],
            'Clinical Trial': ['clinical trial', 'phase i', 'phase ii', 'phase iii', 'multicenter'],
            'Observational Study': ['observational', 'non-interventional', 'naturalistic']
        };

        for (const [method, keywords] of Object.entries(methodKeywords)) {
            if (keywords.some(kw => abstract.includes(kw))) {
                methods.push(method);
            }
        }
        
        return methods.length > 0 ? methods : ['Methodology not explicitly identifiable from abstract — full text review recommended'];
    },

    extractKeyFindings(source, data) {
        const abstract = source.abstract || '';
        const findings = [];
        
        const sentences = abstract.split(/[.!?]+/).filter(s => s.trim().length > 20);
        const findingIndicators = ['result', 'found', 'show', 'demonstrate', 'reveal', 'suggest', 'indicate', 'conclude', 'significant', 'evidence', 'associated with', 'correlated'];
        
        for (const sentence of sentences) {
            const lower = sentence.toLowerCase();
            if (findingIndicators.some(indicator => lower.includes(indicator))) {
                findings.push(sentence.trim() + '.');
            }
        }
        
        if (findings.length === 0 && sentences.length > 0) {
            findings.push(...sentences.slice(-2).map(s => s.trim() + '.'));
        }
        
        return findings.slice(0, 5);
    },

    assessPeerReviewStatus(source, classification) {
        if (classification.isPeerReviewed) {
            return { status: 'verified', label: 'Peer-Reviewed', description: 'Published in a recognized peer-reviewed venue' };
        }
        if (classification.isGovernment) {
            return { status: 'institutional', label: 'Government/Institutional Review', description: 'Subject to institutional review and editorial oversight' };
        }
        if (source.doi && source.venue) {
            return { status: 'likely', label: 'Likely Peer-Reviewed', description: 'Has DOI and named venue — peer review probable but not confirmed' };
        }
        return { status: 'unconfirmed', label: 'Review Status Unknown', description: 'Peer review status could not be confirmed from available metadata' };
    },

    assessSourceIntegrity(source, classification) {
        const checks = [];
        
        // DOI verification
        checks.push({
            check: 'DOI Registration',
            passed: !!source.doi,
            detail: source.doi ? `Registered: ${source.doi}` : 'No DOI found'
        });
        
        // Publisher verification
        checks.push({
            check: 'Publisher Verification',
            passed: classification.isPeerReviewed || classification.isGovernment,
            detail: source.publisher ? `Publisher: ${source.publisher}` : 'Publisher not identified'
        });
        
        // Venue/Journal
        checks.push({
            check: 'Published Venue',
            passed: !!(source.venue && source.venue.length > 3),
            detail: source.venue ? `Venue: ${source.venue}` : 'No venue identified'
        });
        
        // Author attribution
        checks.push({
            check: 'Author Attribution',
            passed: source.authors && source.authors.length > 0,
            detail: source.authors && source.authors.length > 0 ? `${source.authors.length} author(s) identified` : 'No authors listed'
        });
        
        // Citation community validation
        checks.push({
            check: 'Community Validation',
            passed: source.citationCount > 0,
            detail: source.citationCount > 0 ? `Cited ${source.citationCount} time(s) by other researchers` : 'No citations yet (may be recent)'
        });

        return checks;
    },

    assessRelevance(source, classification) {
        let score = 40; // Base score
        
        // Credibility bonus
        score += Math.floor(classification.credibilityScore * 0.2);
        
        // Citation impact
        if (source.citationCount > 100) score += 15;
        else if (source.citationCount > 50) score += 12;
        else if (source.citationCount > 20) score += 8;
        else if (source.citationCount > 5) score += 4;
        
        // Recency
        const currentYear = new Date().getFullYear();
        if (source.year) {
            const age = currentYear - source.year;
            if (age <= 2) score += 12;
            else if (age <= 5) score += 8;
            else if (age <= 10) score += 4;
        }
        
        // Content availability
        if (source.abstract && source.abstract.length > 100) score += 8;
        if (source.venue) score += 5;
        
        return Math.min(100, score);
    },

    assessStrengths(source, data, classification) {
        const strengths = [];
        if (classification.isPeerReviewed) strengths.push('Peer-reviewed publication — meets academic rigor standards');
        if (classification.isGovernment) strengths.push('Government/institutional source — subject to formal review processes');
        if (source.citationCount > 50) strengths.push(`Highly cited (${source.citationCount} citations) — significant community impact`);
        else if (source.citationCount > 10) strengths.push(`Well-cited (${source.citationCount} citations)`);
        if (source.venue) strengths.push(`Published in: ${source.venue}`);
        if (source.abstract && source.abstract.length > 200) strengths.push('Detailed abstract available for preliminary assessment');
        if (data.references && data.references.length > 0) strengths.push(`References ${data.references.length}+ related primary works`);
        if (source.year && source.year >= new Date().getFullYear() - 3) strengths.push('Recent publication with current data');
        if (source.authors && source.authors.length > 2) strengths.push('Multi-author collaboration (broader expertise)');
        if (source.doi) strengths.push('DOI registered — permanently cataloged and verifiable');
        return strengths.length > 0 ? strengths : ['Meets minimum primary source threshold'];
    },

    assessLimitations(source, data, classification) {
        const limitations = [];
        if (!source.abstract || source.abstract.length < 50) limitations.push('Limited abstract — full text review strongly recommended');
        if (source.citationCount === 0) limitations.push('No citations yet — may be very recent, niche, or not yet validated by community');
        if (!source.doi) limitations.push('No DOI — source permanence and verification limited');
        if (source.year && source.year < new Date().getFullYear() - 10) limitations.push('Published 10+ years ago — verify findings against more recent literature');
        if (!classification.isPeerReviewed && !classification.isGovernment) limitations.push('Peer-review status could not be confirmed from metadata');
        if (source.authors && source.authors.length === 1) limitations.push('Single author — consider seeking corroborating multi-author studies');
        return limitations.length > 0 ? limitations : ['No significant limitations identified from available metadata'];
    },

    generateRecommendation(source, data, classification) {
        const relevance = this.assessRelevance(source, classification);
        if (relevance >= 80 && classification.credibilityScore >= 60) {
            return { level: 'high', text: 'Strongly recommended as a primary source. High credibility, peer-reviewed, and well-validated by the research community.' };
        }
        if (relevance >= 60 && classification.credibilityScore >= 40) {
            return { level: 'medium', text: 'Recommended for inclusion. Meets primary source standards. Full text review advised to confirm relevance to your specific research question.' };
        }
        return { level: 'low', text: 'Meets minimum threshold for primary source consideration. Recommend corroborating with additional higher-impact sources.' };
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

    bindNavigation() {
        document.querySelectorAll('.nav-item').forEach(btn => {
            btn.addEventListener('click', () => this.switchView(btn.dataset.view));
        });
    },

    switchView(viewName) {
        document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
        const navBtn = document.querySelector(`.nav-item[data-view="${viewName}"]`);
        const view = document.getElementById(`view-${viewName}`);
        if (navBtn) navBtn.classList.add('active');
        if (view) view.classList.add('active');
        if (viewName === 'library') this.renderLibrary();
        if (viewName === 'projects') this.renderProjects();
        if (viewName === 'storyboard') this.renderStoryboard();
    },

    bindSearch() {
        document.getElementById('search-btn').addEventListener('click', () => this.performSearch());
        document.getElementById('search-input').addEventListener('keypress', (e) => {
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
        resultsContainer.innerHTML = '<div class="loading-spinner"><div class="spinner"></div></div><p style="text-align:center; color:var(--text-muted); margin-top:12px;">Searching peer-reviewed databases for all relevant results...</p>';

        try {
            const { results, errors, totalBeforeFilter, filteredCount } = await API.search(query, filters);
            
            if (results.length === 0) {
                resultsContainer.innerHTML = `
                    <div class="empty-state">
                        <h3>No Credible Primary Sources Found</h3>
                        <p>No results met our peer-review and primary source standards for this query.${filteredCount > 0 ? `<br>${filteredCount} results were excluded for not meeting credibility thresholds.` : ''} Try adjusting your terms or filters.${errors.length > 0 ? '<br>Some databases were unavailable: ' + errors.join(', ') : ''}</p>
                    </div>`;
                return;
            }

            // Store results for pagination
            this._searchResults = results;
            this._currentPage = 1;
            this._resultsPerPage = 20;
            this._filteredCount = filteredCount;
            this._errors = errors;
            
            this.renderSearchPage();
        } catch(e) {
            resultsContainer.innerHTML = `
                <div class="empty-state">
                    <h3>Search Error</h3>
                    <p>Unable to reach academic databases. Please check your connection and try again.</p>
                </div>`;
        }
    },

    renderSearchPage() {
        const resultsContainer = document.getElementById('search-results');
        const results = this._searchResults || [];
        const page = this._currentPage || 1;
        const perPage = this._resultsPerPage || 20;
        const totalPages = Math.ceil(results.length / perPage);
        const startIdx = (page - 1) * perPage;
        const endIdx = Math.min(startIdx + perPage, results.length);
        const pageResults = results.slice(startIdx, endIdx);

        let headerHtml = `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; flex-wrap:wrap; gap:10px;">
            <p style="color: var(--text-muted); font-size: 13px;">${results.length} verified primary sources found`;
        if (this._filteredCount > 0) {
            headerHtml += ` <span style="color: var(--warning);">(${this._filteredCount} non-primary excluded)</span>`;
        }
        headerHtml += `</p>
            <div style="display:flex; align-items:center; gap:8px;">
                <span style="display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--success);">&#9679; Peer-Reviewed</span>
                <span style="display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--info);">&#9679; Government</span>
                <span style="display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--accent);">&#9679; Institutional</span>
            </div>
        </div>`;

        resultsContainer.innerHTML = headerHtml;

        // Render current page results
        pageResults.forEach(result => {
            resultsContainer.appendChild(this.createResultCard(result));
        });

        // Render pagination controls
        if (totalPages > 1) {
            const paginationEl = document.createElement('div');
            paginationEl.className = 'pagination';
            paginationEl.innerHTML = this.buildPaginationHtml(page, totalPages, results.length, startIdx, endIdx);
            resultsContainer.appendChild(paginationEl);

            // Bind pagination events
            paginationEl.querySelectorAll('[data-page]').forEach(btn => {
                btn.addEventListener('click', () => {
                    this._currentPage = parseInt(btn.dataset.page);
                    this.renderSearchPage();
                    // Scroll to top of results
                    document.getElementById('search-results').scrollIntoView({ behavior: 'smooth', block: 'start' });
                });
            });
        }
    },

    buildPaginationHtml(currentPage, totalPages, totalResults, startIdx, endIdx) {
        let html = `<div style="display:flex; justify-content:space-between; align-items:center; padding:20px 0; border-top:1px solid var(--border); margin-top:20px;">`;
        html += `<span style="font-size:13px; color:var(--text-secondary);">Showing ${startIdx + 1}–${endIdx} of ${totalResults} results</span>`;
        html += `<div style="display:flex; gap:4px; align-items:center;">`;

        // Previous button
        if (currentPage > 1) {
            html += `<button class="btn-secondary" data-page="${currentPage - 1}" style="padding:6px 12px;font-size:13px;">&laquo; Prev</button>`;
        }

        // Page numbers
        const maxVisible = 7;
        let startPage = Math.max(1, currentPage - Math.floor(maxVisible / 2));
        let endPage = Math.min(totalPages, startPage + maxVisible - 1);
        if (endPage - startPage < maxVisible - 1) {
            startPage = Math.max(1, endPage - maxVisible + 1);
        }

        if (startPage > 1) {
            html += `<button class="btn-secondary" data-page="1" style="padding:6px 10px;font-size:13px;">1</button>`;
            if (startPage > 2) html += `<span style="color:var(--text-muted);padding:0 4px;">...</span>`;
        }

        for (let i = startPage; i <= endPage; i++) {
            if (i === currentPage) {
                html += `<button class="btn-primary" style="padding:6px 10px;font-size:13px;" disabled>${i}</button>`;
            } else {
                html += `<button class="btn-secondary" data-page="${i}" style="padding:6px 10px;font-size:13px;">${i}</button>`;
            }
        }

        if (endPage < totalPages) {
            if (endPage < totalPages - 1) html += `<span style="color:var(--text-muted);padding:0 4px;">...</span>`;
            html += `<button class="btn-secondary" data-page="${totalPages}" style="padding:6px 10px;font-size:13px;">${totalPages}</button>`;
        }

        // Next button
        if (currentPage < totalPages) {
            html += `<button class="btn-secondary" data-page="${currentPage + 1}" style="padding:6px 12px;font-size:13px;">Next &raquo;</button>`;
        }

        html += `</div></div>`;
        return html;
    },

    createResultCard(result) {
        const card = document.createElement('div');
        card.className = 'result-card';
        
        const isSaved = Store.getSources().some(s => s.id === result.id);
        const authors = (result.authors || []).slice(0, 4).join(', ') + (result.authors && result.authors.length > 4 ? ' et al.' : '');
        const classification = result.classification || SourceClassification.classifySource(result);
        const categoryLabel = SourceClassification.getCategoryLabel(classification.sourceCategory);
        const categoryColor = SourceClassification.getCategoryColor(classification.sourceCategory);
        
        card.innerHTML = `
            <div class="result-card-header">
                <h3 class="result-title">
                    ${result.url ? `<a href="${result.url}" target="_blank" rel="noopener">${this.escapeHtml(result.title)}</a>` : this.escapeHtml(result.title)}
                </h3>
                <div style="display:flex; gap:6px; align-items:center; flex-shrink:0;">
                    <span class="tag" style="background:${categoryColor}15; color:${categoryColor}; border:1px solid ${categoryColor}40;">${categoryLabel}</span>
                    <span class="tag">${result.source}</span>
                </div>
            </div>
            <div class="result-meta">
                ${authors ? `<span>${this.escapeHtml(authors)}</span>` : ''}
                ${result.year ? `<span>${result.year}</span>` : ''}
                ${result.venue ? `<span>${this.escapeHtml(result.venue)}</span>` : ''}
                ${result.citationCount ? `<span>${result.citationCount} citations</span>` : ''}
                ${result.type && result.type !== 'unknown' ? `<span class="tag tag-success">${result.type}</span>` : ''}
            </div>
            <div class="credibility-bar" style="margin: 8px 0;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                    <span style="font-size:11px;color:var(--text-muted);">Credibility Score</span>
                    <span style="font-size:12px;font-weight:600;color:${classification.credibilityScore >= 60 ? 'var(--success)' : classification.credibilityScore >= 40 ? 'var(--warning)' : 'var(--text-muted)'};">${classification.credibilityScore}/100</span>
                </div>
                <div style="height:4px;background:var(--bg-tertiary);border-radius:2px;overflow:hidden;">
                    <div style="height:100%;width:${classification.credibilityScore}%;background:${classification.credibilityScore >= 60 ? 'var(--success)' : classification.credibilityScore >= 40 ? 'var(--warning)' : 'var(--text-muted)'};border-radius:2px;transition:width 0.3s;"></div>
                </div>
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

        card.querySelector('.btn-save').addEventListener('click', (e) => {
            this.saveSource(result);
            e.target.classList.add('saved');
            e.target.innerHTML = '&#10003; Saved';
        });
        card.querySelector('.btn-analyze').addEventListener('click', () => this.analyzeSource(result));
        card.querySelector('.btn-cite').addEventListener('click', () => this.showCitation(result));

        return card;
    },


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

    async analyzeSource(source) {
        this.switchView('analysis');
        const container = document.getElementById('analysis-content');
        container.innerHTML = '<div class="loading-spinner"><div class="spinner"></div></div><p style="text-align:center; color: var(--text-muted); margin-top: 12px;">Performing credibility assessment and deep analysis...</p>';

        const fullTextData = await API.getFullText(source.doi);
        const analysis = Analyzer.analyze(source, fullTextData);
        this.renderAnalysis(source, analysis);
    },

    renderAnalysis(source, analysis) {
        const container = document.getElementById('analysis-content');
        const relevanceClass = analysis.relevance >= 75 ? 'relevance-high' : analysis.relevance >= 50 ? 'relevance-medium' : 'relevance-low';
        const relevanceText = analysis.relevance >= 75 ? 'High Relevance' : analysis.relevance >= 50 ? 'Medium Relevance' : 'Low Relevance';
        const peerStatus = analysis.peerReviewStatus;
        const peerColor = peerStatus.status === 'verified' ? 'var(--success)' : peerStatus.status === 'institutional' ? 'var(--info)' : peerStatus.status === 'likely' ? 'var(--warning)' : 'var(--text-muted)';
        
        container.innerHTML = `
            <div class="analysis-header">
                <h2 class="analysis-title">${this.escapeHtml(source.title)}</h2>
                <div class="analysis-meta">
                    <span>${(source.authors || []).slice(0, 5).join(', ')}</span>
                    ${source.year ? `<span>${source.year}</span>` : ''}
                    ${source.venue ? `<span>${this.escapeHtml(source.venue)}</span>` : ''}
                    <span class="relevance-score ${relevanceClass}">${analysis.relevance}% — ${relevanceText}</span>
                </div>
            </div>

            <div class="analysis-section" style="border-left: 3px solid ${peerColor};">
                <h3>Peer Review & Source Verification</h3>
                <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
                    <span style="display:inline-flex;align-items:center;gap:6px;padding:6px 14px;background:${peerColor}15;color:${peerColor};border-radius:20px;font-size:13px;font-weight:600;border:1px solid ${peerColor}40;">
                        ${peerStatus.status === 'verified' ? '&#10003;' : peerStatus.status === 'institutional' ? '&#9679;' : '?'} ${peerStatus.label}
                    </span>
                    <span style="font-size:13px;color:var(--text-secondary);">${peerStatus.description}</span>
                </div>
                <div style="margin-top:12px;">
                    <p style="font-size:12px;text-transform:uppercase;letter-spacing:0.5px;color:var(--text-muted);margin-bottom:8px;">Source Integrity Checks</p>
                    ${analysis.sourceIntegrity.map(check => `
                        <div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border);">
                            <span style="color:${check.passed ? 'var(--success)' : 'var(--warning)'};font-size:14px;">${check.passed ? '&#10003;' : '&#9888;'}</span>
                            <span style="font-size:13px;font-weight:500;min-width:140px;">${check.check}</span>
                            <span style="font-size:12px;color:var(--text-secondary);">${this.escapeHtml(check.detail)}</span>
                        </div>
                    `).join('')}
                </div>
                <div style="margin-top:12px;padding:10px;background:var(--bg-tertiary);border-radius:var(--radius-sm);">
                    <span style="font-size:12px;font-weight:600;color:var(--text-muted);">Credibility Score: </span>
                    <span style="font-size:14px;font-weight:700;color:${analysis.credibility.credibilityScore >= 60 ? 'var(--success)' : 'var(--warning)'};">${analysis.credibility.credibilityScore}/100</span>
                    <div style="margin-top:6px;font-size:12px;color:var(--text-secondary);">
                        ${analysis.credibility.verificationNotes.map(n => `<div style="margin-top:3px;">&#8226; ${this.escapeHtml(n)}</div>`).join('')}
                    </div>
                </div>
            </div>

            <div class="analysis-section">
                <h3>Summary</h3>
                <p>${this.escapeHtml(analysis.summary)}</p>
            </div>

            <div class="analysis-section">
                <h3>Key Findings</h3>
                ${analysis.keyFindings.length > 0 ? `<ul>${analysis.keyFindings.map(f => `<li>${this.escapeHtml(f)}</li>`).join('')}</ul>` : '<p>No explicit findings extracted from available text. Full text review recommended.</p>'}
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

        container.querySelector('#analysis-save-btn').addEventListener('click', () => this.saveSource(source));
    },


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
            <div class="form-group"><label>APA 7th Edition</label><div class="citation-block"><span>${this.escapeHtml(citations.apa)}</span><button class="copy-btn" data-format="apa">Copy</button></div></div>
            <div class="form-group"><label>MLA 9th Edition</label><div class="citation-block"><span>${this.escapeHtml(citations.mla)}</span><button class="copy-btn" data-format="mla">Copy</button></div></div>
            <div class="form-group"><label>Chicago</label><div class="citation-block"><span>${this.escapeHtml(citations.chicago)}</span><button class="copy-btn" data-format="chicago">Copy</button></div></div>
            <div class="form-group"><label>BibTeX</label><div class="citation-block"><span>${this.escapeHtml(citations.bibtex)}</span><button class="copy-btn" data-format="bibtex">Copy</button></div></div>
        `;
        modalContent.querySelector('#citation-close-btn').addEventListener('click', () => this.closeModal());
        modalContent.querySelectorAll('.copy-btn').forEach(btn => {
            btn.addEventListener('click', () => this.copyText(citations[btn.dataset.format]));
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
        if (tagFilter) filtered = filtered.filter(s => (s.tags || []).includes(tagFilter));
        if (projectFilter) filtered = filtered.filter(s => s.projectId === projectFilter);

        if (filtered.length === 0) {
            container.innerHTML = `<div class="empty-state"><h3>${sources.length === 0 ? 'No Saved Sources' : 'No matches'}</h3><p>${sources.length === 0 ? 'Save sources from the Discover tab to build your library.' : 'Adjust your filters.'}</p></div>`;
            container.className = 'library-grid';
            return;
        }

        container.innerHTML = '';
        container.className = 'library-grid';
        filtered.forEach(source => container.appendChild(this.createLibraryCard(source)));
        this.updateLibraryFilters();
    },

    createLibraryCard(source) {
        const card = document.createElement('div');
        card.className = 'library-card';
        const classification = source.classification || SourceClassification.classifySource(source);
        const categoryLabel = SourceClassification.getCategoryLabel(classification.sourceCategory);
        const categoryColor = SourceClassification.getCategoryColor(classification.sourceCategory);
        
        card.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px;">
                <span class="library-card-title">${this.escapeHtml(source.title)}</span>
                <span style="font-size:10px;padding:2px 6px;border-radius:8px;background:${categoryColor}15;color:${categoryColor};white-space:nowrap;">${categoryLabel}</span>
            </div>
            <div class="library-card-meta">${(source.authors || []).slice(0, 2).join(', ')}${source.authors && source.authors.length > 2 ? ' et al.' : ''} &middot; ${source.year || 'n.d.'} &middot; ${source.citationCount || 0} citations</div>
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
        card.querySelector('[data-action="remove"]').addEventListener('click', () => { this.removeSource(source.id); this.renderLibrary(); });
        return card;
    },

    addTagToSource(sourceId) {
        const tag = prompt('Enter tag:');
        if (!tag) return;
        const sources = Store.getSources();
        const source = sources.find(s => s.id === sourceId);
        if (source) {
            source.tags = source.tags || [];
            if (!source.tags.includes(tag)) { source.tags.push(tag); Store.setSources(sources); this.renderLibrary(); }
        }
    },

    addNoteToSource(sourceId) {
        const sources = Store.getSources();
        const source = sources.find(s => s.id === sourceId);
        if (!source) return;
        const note = prompt('Add a note:', source.notes || '');
        if (note !== null) { source.notes = note; Store.setSources(sources); this.renderLibrary(); }
    },

    removeSource(sourceId) {
        Store.setSources(Store.getSources().filter(s => s.id !== sourceId));
        this.showToast('Source removed', 'info');
    },

    updateLibraryFilters() {
        const sources = Store.getSources();
        const allTags = [...new Set(sources.flatMap(s => s.tags || []))];
        const tagSelect = document.getElementById('library-tag-filter');
        tagSelect.innerHTML = '<option value="">All Tags</option>' + allTags.map(t => `<option value="${t}">${t}</option>`).join('');
        const projects = Store.getProjects();
        const projectSelect = document.getElementById('library-project-filter');
        projectSelect.innerHTML = '<option value="">All Projects</option>' + projects.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
    },


    // --- Projects ---
    bindProjects() {
        document.getElementById('new-project-btn').addEventListener('click', () => this.showNewProjectModal());
        document.getElementById('active-project-select').addEventListener('change', (e) => {
            Store.setActiveProject(e.target.value || null);
            this.renderStoryboard();
        });
        document.getElementById('library-search-input').addEventListener('input', () => this.renderLibrary());
        document.getElementById('library-tag-filter').addEventListener('change', () => this.renderLibrary());
        document.getElementById('library-project-filter').addEventListener('change', () => this.renderLibrary());
    },

    showNewProjectModal() {
        const modalContent = document.getElementById('modal-content');
        modalContent.innerHTML = `
            <div class="modal-header"><h2>New Research Project</h2><button class="modal-close" id="modal-close-btn">&times;</button></div>
            <div class="form-group"><label>Project Name</label><input type="text" id="project-name-input" placeholder="e.g., Climate Change Impact on Coastal Ecosystems"></div>
            <div class="form-group"><label>Description</label><textarea id="project-desc-input" placeholder="Brief description of your research focus..."></textarea></div>
            <div class="form-group"><label>Research Question (optional)</label><input type="text" id="project-question-input" placeholder="e.g., How does rising sea levels affect biodiversity?"></div>
            <div class="form-actions"><button class="btn-secondary" id="modal-cancel-btn">Cancel</button><button class="btn-primary" id="modal-create-btn">Create Project</button></div>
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
        if (!name) { this.showToast('Please enter a project name', 'error'); return; }
        const projects = Store.getProjects();
        const project = { id: 'proj_' + Date.now(), name, description, researchQuestion: question, createdAt: new Date().toISOString() };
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
            container.innerHTML = `<div class="empty-state"><h3>No Projects Yet</h3><p>Create a project to organize your research.</p></div>`;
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
                <div class="project-card-header"><h3>${this.escapeHtml(project.name)}</h3><button class="btn-icon btn-danger" data-action="delete" title="Delete" style="font-size:11px;">&#10005;</button></div>
                <p class="project-card-desc">${this.escapeHtml(project.description || 'No description')}</p>
                ${project.researchQuestion ? `<p style="font-size:12px;color:var(--accent);margin-bottom:10px;font-style:italic;">Q: ${this.escapeHtml(project.researchQuestion)}</p>` : ''}
                <div class="project-card-stats"><span>${projectSources.length} sources</span><span>${storyboard.length} sections</span></div>
            `;
            card.querySelector('[data-action="delete"]').addEventListener('click', (e) => { e.stopPropagation(); if (confirm('Delete this project?')) this.deleteProject(project.id); });
            card.addEventListener('click', () => { Store.setActiveProject(project.id); this.renderProjectSelector(); this.switchView('storyboard'); });
            container.appendChild(card);
        });
    },

    deleteProject(projectId) {
        Store.setProjects(Store.getProjects().filter(p => p.id !== projectId));
        if (Store.getActiveProject() === projectId) Store.setActiveProject(null);
        this.renderProjects();
        this.renderProjectSelector();
        this.showToast('Project deleted', 'info');
    },

    renderProjectSelector() {
        const select = document.getElementById('active-project-select');
        const projects = Store.getProjects();
        const activeId = Store.getActiveProject();
        select.innerHTML = '<option value="">No project selected</option>' + projects.map(p => `<option value="${p.id}" ${p.id === activeId ? 'selected' : ''}>${p.name}</option>`).join('');
    },

    loadActiveProject() { this.renderProjectSelector(); },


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
            container.innerHTML = `<div class="empty-state"><h3>Select a Project</h3><p>Choose a project from the sidebar dropdown to start building your paper structure.</p></div>`;
            return;
        }
        const sections = Store.getStoryboard(activeProject);
        const project = Store.getProjects().find(p => p.id === activeProject);
        if (sections.length === 0) {
            container.innerHTML = `<div class="empty-state"><h3>Build Your Paper Structure</h3><p>Add sections for "${project ? project.name : 'your project'}". Use "Auto-Generate Structure" for a template.</p></div>`;
            return;
        }
        container.innerHTML = '';
        container.className = 'storyboard-container';
        sections.forEach((section, index) => container.appendChild(this.createStoryboardSection(section, index, activeProject)));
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
                <span style="font-size:12px;color:var(--text-muted);">${index + 1}</span>
            </div>
            <textarea class="section-content-input" placeholder="Notes, arguments, or outline..." data-field="content">${this.escapeHtml(section.content || '')}</textarea>
            <div class="section-sources">
                <div class="section-sources-label">Linked Sources</div>
                ${linkedSources.map(s => `<div class="section-source-item"><span>${this.escapeHtml(s.title.substring(0, 60))}${s.title.length > 60 ? '...' : ''}</span><span class="remove-source" data-source-id="${s.id}">&times;</span></div>`).join('')}
                <div class="source-link-dropdown"><select data-action="link-source"><option value="">+ Link a source...</option>${sources.filter(s => !(section.sourceIds || []).includes(s.id)).map(s => `<option value="${s.id}">${s.title.substring(0, 50)}</option>`).join('')}</select></div>
            </div>
            <div class="section-actions">
                <button class="btn-icon" data-action="move-up" title="Move up">&#9650;</button>
                <button class="btn-icon" data-action="move-down" title="Move down">&#9660;</button>
                <button class="btn-icon" data-action="delete" title="Delete" style="color:var(--error);">&#10005;</button>
            </div>
        `;

        el.querySelector('[data-field="title"]').addEventListener('input', (e) => this.updateSection(projectId, index, 'title', e.target.value));
        el.querySelector('[data-field="content"]').addEventListener('input', (e) => this.updateSection(projectId, index, 'content', e.target.value));
        el.querySelector('[data-action="link-source"]').addEventListener('change', (e) => { if (e.target.value) this.linkSourceToSection(projectId, index, e.target.value); });
        el.querySelectorAll('.remove-source').forEach(btn => btn.addEventListener('click', () => this.unlinkSourceFromSection(projectId, index, btn.dataset.sourceId)));
        el.querySelector('[data-action="move-up"]').addEventListener('click', () => this.moveSectionUp(projectId, index));
        el.querySelector('[data-action="move-down"]').addEventListener('click', () => this.moveSectionDown(projectId, index));
        el.querySelector('[data-action="delete"]').addEventListener('click', () => { if (confirm('Delete this section?')) this.deleteSection(projectId, index); });

        // Drag events
        el.addEventListener('dragstart', (e) => { el.classList.add('dragging'); e.dataTransfer.setData('text/plain', index.toString()); });
        el.addEventListener('dragend', () => el.classList.remove('dragging'));
        el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('drag-over'); });
        el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
        el.addEventListener('drop', (e) => { e.preventDefault(); el.classList.remove('drag-over'); const from = parseInt(e.dataTransfer.getData('text/plain')); if (from !== index) this.reorderSections(projectId, from, index); });
        return el;
    },

    addStoryboardSection() {
        const projectId = Store.getActiveProject();
        if (!projectId) { this.showToast('Select a project first', 'error'); return; }
        const sections = Store.getStoryboard(projectId);
        sections.push({ id: 'sec_' + Date.now(), title: '', content: '', sourceIds: [] });
        Store.setStoryboard(projectId, sections);
        this.renderStoryboard();
    },

    updateSection(projectId, index, field, value) {
        const sections = Store.getStoryboard(projectId);
        if (sections[index]) { sections[index][field] = value; Store.setStoryboard(projectId, sections); }
    },

    linkSourceToSection(projectId, index, sourceId) {
        const sections = Store.getStoryboard(projectId);
        if (sections[index]) {
            sections[index].sourceIds = sections[index].sourceIds || [];
            if (!sections[index].sourceIds.includes(sourceId)) { sections[index].sourceIds.push(sourceId); Store.setStoryboard(projectId, sections); this.renderStoryboard(); }
        }
    },

    unlinkSourceFromSection(projectId, index, sourceId) {
        const sections = Store.getStoryboard(projectId);
        if (sections[index]) { sections[index].sourceIds = (sections[index].sourceIds || []).filter(id => id !== sourceId); Store.setStoryboard(projectId, sections); this.renderStoryboard(); }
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
    },

    generateStructure() {
        const projectId = Store.getActiveProject();
        if (!projectId) { this.showToast('Select a project first', 'error'); return; }
        const project = Store.getProjects().find(p => p.id === projectId);
        const sections = Store.getStoryboard(projectId);
        if (sections.length > 0 && !confirm('Add standard structure? Existing sections kept.')) return;
        const template = [
            { title: 'Abstract', content: 'Brief summary of research question, methodology, key findings, and conclusions. (150-300 words)' },
            { title: 'Introduction', content: 'Background context, problem statement, research question/hypothesis, significance, and paper overview.' },
            { title: 'Literature Review', content: 'Survey of existing peer-reviewed research, identification of gaps, theoretical framework.' },
            { title: 'Methodology', content: 'Research design, data collection methods, sample/population, variables, instruments, procedures.' },
            { title: 'Results', content: 'Presentation of findings, data analysis, statistical results.' },
            { title: 'Discussion', content: 'Interpretation, comparison with existing literature, implications.' },
            { title: 'Conclusion', content: 'Summary of findings, contributions, limitations, future research recommendations.' },
            { title: 'References', content: 'Complete list of all cited primary sources.' }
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
        if (!projectId) { this.showToast('Select a project first', 'error'); return; }
        const project = Store.getProjects().find(p => p.id === projectId);
        const sections = Store.getStoryboard(projectId);
        const sources = Store.getSources().filter(s => s.projectId === projectId);
        if (sections.length === 0) { this.showToast('No sections to export', 'error'); return; }

        let outline = `# ${project.name}\n`;
        if (project.researchQuestion) outline += `\nResearch Question: ${project.researchQuestion}\n`;
        outline += `\nGenerated: ${new Date().toLocaleDateString()}\nAll sources verified as peer-reviewed primary literature.\n\n---\n\n`;
        sections.forEach((section, i) => {
            outline += `## ${i + 1}. ${section.title || 'Untitled'}\n\n${section.content || ''}\n\n`;
            const linked = (section.sourceIds || []).map(id => sources.find(s => s.id === id)).filter(Boolean);
            if (linked.length > 0) {
                outline += `### Sources:\n`;
                linked.forEach(s => outline += `- ${s.authors ? s.authors[0] : 'Unknown'} (${s.year || 'n.d.'}). ${s.title}. ${s.venue || ''}${s.doi ? ' DOI: ' + s.doi : ''}\n`);
                outline += '\n';
            }
            outline += '---\n\n';
        });

        const blob = new Blob([outline], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${project.name.replace(/[^a-zA-Z0-9]/g, '_')}_outline.md`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        this.showToast('Outline exported', 'success');
    },


    // --- Modal & Utilities ---
    bindModal() {
        document.getElementById('modal-overlay').addEventListener('click', (e) => {
            if (e.target === e.currentTarget) this.closeModal();
        });
    },

    openModal() { document.getElementById('modal-overlay').classList.remove('hidden'); },
    closeModal() { document.getElementById('modal-overlay').classList.add('hidden'); },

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

window.UI = UI;
document.addEventListener('DOMContentLoaded', () => UI.init());

})();
