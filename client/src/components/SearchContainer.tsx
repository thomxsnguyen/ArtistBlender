import React, { useState, useEffect, useRef } from "react";
import { spotifyApi } from "../utils/api";
import type { Artist } from "../types";

interface SearchContainerProps {
  selectedArtists: Artist[];
  onArtistsChange: (artists: Artist[]) => void;
  onShuffle: () => void;
  isLoading: boolean;
  showControls: boolean;
  hideGenerate?: boolean;
}

export const SearchContainer: React.FC<SearchContainerProps> = ({
  selectedArtists,
  onArtistsChange,
  onShuffle,
  isLoading,
  hideGenerate = false,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Artist[]>([]);
  const [searchError, setSearchError] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setShowDropdown(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    let active = true;
    const controller = new AbortController();
    setSearchError("");
    setActiveIndex(0);
    if (searchQuery.trim()) {
      setIsSearching(true);
      searchTimeoutRef.current = setTimeout(async () => {
        try {
          const results = await spotifyApi.searchArtists(searchQuery, controller.signal);
          if (!active) return;
          setSearchResults(results.artists);
          setShowDropdown(true);
        } catch (error) {
          if (!active) return;
          console.error("Search error:", error);
          setSearchError("Search failed. Edit your search to retry, or reconnect Spotify.");
          setSearchResults([]);
        } finally {
          if (active) setIsSearching(false);
        }
      }, 300);
    } else {
      setSearchResults([]);
      setShowDropdown(false);
      setIsSearching(false);
    }

    return () => {
      active = false;
      controller.abort();
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [searchQuery]);

  const handleArtistSelect = (artist: Artist) => {
    if (selectedArtists.length >= 10) { setSearchError("Choose up to 10 artists."); return; }
    if (!selectedArtists.some((a) => a.id === artist.id)) {
      onArtistsChange([...selectedArtists, artist]);
    }
    setSearchQuery("");
    setShowDropdown(false);
  };

  const handleRemoveArtist = (artistId: string) => {
    onArtistsChange(selectedArtists.filter((a) => a.id !== artistId));
  };

  const clearSearch = () => {
    setSearchQuery("");
    setShowDropdown(false);
    setSearchResults([]);
  };

  return (
    <div className="artist-picker">
      <div className="artist-search" ref={dropdownRef}>
        <div className="search-field">
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.5" /><path d="m16 16 5 5" /></svg>
          <input
            aria-label="Search artists" role="combobox" aria-autocomplete="list"
            aria-expanded={showDropdown} aria-controls="artist-results"
            aria-activedescendant={showDropdown && searchResults[activeIndex] ? `artist-${activeIndex}` : undefined}
            value={searchQuery} placeholder="Search for an artist you love"
            onChange={e => setSearchQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === "Escape") setShowDropdown(false);
              if (e.key === "ArrowDown") { e.preventDefault(); setShowDropdown(true); setActiveIndex(i => Math.min(i + 1, searchResults.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setActiveIndex(i => Math.max(i - 1, 0)); }
              if (e.key === "Enter" && showDropdown && searchResults[activeIndex]) { e.preventDefault(); handleArtistSelect(searchResults[activeIndex]); }
            }}
          />
          {isSearching && <span className="search-spinner" role="status" aria-label="Searching" />}
          {searchQuery && <button className="icon-button" aria-label="Clear search" onClick={clearSearch}>×</button>}
        </div>
        {searchError && <p role="alert" className="search-error">{searchError}</p>}
        {showDropdown && !isSearching && !searchResults.length && <p role="status" className="search-no-results">No artists found. Try another name.</p>}
        {showDropdown && searchResults.length > 0 && <div id="artist-results" role="listbox" className="search-results">
          {searchResults.map((artist, index) => <button id={`artist-${index}`} role="option" aria-selected={index === activeIndex} key={artist.id} onClick={() => handleArtistSelect(artist)} className="search-result">
            {artist.image ? <img src={artist.image} alt="" /> : <span className="artist-fallback">♪</span>}
            <span><strong>{artist.name}</strong><small>Artist</small></span><span className="result-add">+</span>
          </button>)}
        </div>}
      </div>
      {selectedArtists.length > 0 ? <div className="selected-artists">{selectedArtists.map(artist => <div className="selected-artist" key={artist.id}>
        <div className="artist-image">{artist.image ? <img src={artist.image} alt="" /> : <span className="artist-fallback">♪</span>}<button aria-label={`Remove ${artist.name}`} onClick={() => handleRemoveArtist(artist.id)}>×</button></div>
        <strong>{artist.name}</strong><small>Artist</small>
      </div>)}</div> : !searchQuery && <div className="artist-empty"><span className="empty-artist-stack"><span>♪</span><span>♫</span><span>♪</span></span><div><h3>Every great mix starts with a few favorites.</h3><p>Search above to add your first artist.</p></div></div>}
      {!hideGenerate && selectedArtists.length > 0 && <button className="button button-green" disabled={isLoading} onClick={onShuffle}>{isLoading ? 'Creating your mix…' : 'Generate mix'}</button>}
    </div>
  );
};
