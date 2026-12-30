import { useEffect } from "react";
import { MapContainer, Polyline, TileLayer, useMap } from "react-leaflet";
import * as L from "leaflet";

type RoutePoint = [latitude: number, longitude: number];

export function OpenStreetMapRoute({ coordinates }: { coordinates: RoutePoint[] }) {
  const bounds = L.latLngBounds(coordinates.map(([latitude, longitude]) => L.latLng(latitude, longitude)));
  return (
    <div className="route-map" aria-label="Road route map">
      <MapContainer center={coordinates[0]} zoom={13} scrollWheelZoom={false} className="leaflet-map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Polyline positions={coordinates} pathOptions={{ color: "#0c6389", weight: 5, opacity: 0.85 }} />
        <FitRoute bounds={bounds} />
      </MapContainer>
    </div>
  );
}

function FitRoute({ bounds }: { bounds: L.LatLngBounds }) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(bounds, { padding: [20, 20], maxZoom: 15 });
  }, [bounds, map]);
  return null;
}
