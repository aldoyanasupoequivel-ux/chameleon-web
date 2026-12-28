import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface MapMarker {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

interface LeafletMapProps {
  center: { lat: number; lng: number };
  zoom: number;
  markers: MapMarker[];
  onSelectMarker?: (markerId: string) => void;
}

export function LeafletMapView({ center, zoom, markers, onSelectMarker }: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      center: [center.lat, center.lng],
      zoom,
      scrollWheelZoom: false,
    });
    mapRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    const bounds: L.LatLngExpression[] = [];

    for (const marker of markers) {
      const point: L.LatLngExpression = [marker.lat, marker.lng];
      bounds.push(point);
      const circle = L.circleMarker(point, {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: '#2563eb',
        fillOpacity: 0.92,
      });
      circle.bindTooltip(marker.label, { direction: 'top' });
      circle.on('click', () => {
        onSelectMarker?.(marker.id);
      });
      circle.addTo(layerGroup);
    }

    if (bounds.length > 1) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [32, 32], maxZoom: 16 });
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [center.lat, center.lng, zoom, markers, onSelectMarker]);

  return (
    <div
      ref={containerRef}
      aria-label="Interactive OpenStreetMap"
      className="h-72 w-full overflow-hidden rounded-2xl border"
      style={{ borderColor: 'var(--border-subtle)', zIndex: 1 }}
    />
  );
}
