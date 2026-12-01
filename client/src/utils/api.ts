import axios from 'axios';
import type { SearchArtistsResponse } from '../types';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';
const api = axios.create({ baseURL, withCredentials: true, timeout: 20000 });

export const spotifyApi = {
  searchArtists: async (query: string, signal?: AbortSignal): Promise<SearchArtistsResponse> => {
    const response = await api.get('/search_artists', { params: { query }, signal });
    return response.data;
  },
  login: (): void => {
    window.location.href = `${baseURL.replace(/\/$/, '')}/`;
  },
};
