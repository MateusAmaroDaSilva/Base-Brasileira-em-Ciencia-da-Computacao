import { apiClient } from './client'
import type { Article, SearchResponse, SearchFilters, SearchType, FilterSearchOptions } from '../types'

interface SearchParams {
  query: string
  searchType: SearchType
  filters: SearchFilters
  options?: FilterSearchOptions
  page: number
  limit: number
  signal?: AbortSignal
}

export async function searchArticles(params: SearchParams): Promise<SearchResponse> {
  const { query, searchType, filters, options, page, limit } = params
  const offset = (page - 1) * limit

  // A booleana vai pelo SQL com as linhas ja estruturadas: o Elasticsearch nao roda em producao
  const endpoint = '/articles/search'

  const body: Record<string, unknown> = {
    query,
    search_type: searchType,
    limit,
    offset,
  }

  if (filters.magazine_id) body.magazine_id = filters.magazine_id
  if (filters.year_from) body.year_from = filters.year_from
  if (filters.year_to) body.year_to = filters.year_to
  if (filters.language) body.language = filters.language
  if (filters.keyword) body.keyword = filters.keyword
  if (filters.has_doi !== null) body.has_doi = filters.has_doi

  if (searchType === 'boolean' && options?.clauses) {
    body.clauses = options.clauses
      .filter((c) => c.term.trim())
      .map((c) => ({ op: c.op, term: c.term.trim(), field: c.field }))
  }

  if (searchType === 'filter' && options) {
    body.search_in = options.search_in
    body.match_mode = options.match_mode
    body.max_results = options.max_results
    if (options.article_types.length > 0) body.article_types = options.article_types
  }

  const { data } = await apiClient.post<SearchResponse>(endpoint, body, { signal: params.signal })
  return data
}

export async function fetchArticleById(id: number): Promise<Article> {
  const { data } = await apiClient.get<Article>(`/articles/${id}`)
  return data
}

export async function fetchSuggestions(q: string, limit = 5): Promise<string[]> {
  const { data } = await apiClient.get<{ suggestions: string[] }>('/articles/elasticsearch/suggest', {
    params: { q, limit },
  })
  return data.suggestions ?? []
}
