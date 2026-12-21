import React, { useCallback, useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { colors } from '../theme';

const DEFAULT_LOCATION = { latitude: 24.8607, longitude: 67.0011 };

const STREET_MAP_HTML = `<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
    <style>html, body, #map { height: 100%; width: 100%; margin: 0; }</style>
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  </head>
  <body>
    <div id="map"></div>
    <script>
      const map = L.map('map').setView([30.3753, 69.3451], 5);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(map);
      let marker = null;
      let serviceArea = null;
      window.setStreetMapLocation = (latitude, longitude, radiusMeters, showMarker) => {
        const location = [latitude, longitude];
        map.invalidateSize();
        if (showMarker) {
          if (marker) marker.setLatLng(location);
          else marker = L.marker(location).addTo(map);
        } else if (marker) {
          map.removeLayer(marker);
          marker = null;
        }
        if (radiusMeters > 0) {
          if (serviceArea) {
            serviceArea.setLatLng(location);
            serviceArea.setRadius(radiusMeters);
          } else {
            serviceArea = L.circle(location, {
              radius: radiusMeters,
              color: '${colors.brand}',
              fillColor: '${colors.brand}',
              fillOpacity: 0.1
            }).addTo(map);
          }
          map.fitBounds(serviceArea.getBounds(), {
            padding: [20, 20],
            maxZoom: 13
          });
        } else if (serviceArea) {
          map.removeLayer(serviceArea);
          serviceArea = null;
        }
        if (radiusMeters <= 0) {
          map.setView(location, showMarker ? 14 : 11);
        }
      };
      map.on('click', (event) => {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          latitude: event.latlng.lat,
          longitude: event.latlng.lng
        }));
      });
    </script>
  </body>
</html>`;

const StreetMap = ({
  coordinate = DEFAULT_LOCATION,
  radiusKm = 0,
  showMarker = true,
  editable = true,
  onLocationSelect,
}) => {
  const webViewRef = useRef(null);
  const mapLoadedRef = useRef(false);

  const syncLocation = useCallback(() => {
    const latitude = Number.isFinite(coordinate?.latitude)
      ? coordinate.latitude
      : DEFAULT_LOCATION.latitude;
    const longitude = Number.isFinite(coordinate?.longitude)
      ? coordinate.longitude
      : DEFAULT_LOCATION.longitude;
    const radiusMeters = Number.isFinite(radiusKm) ? radiusKm * 1000 : 0;

    webViewRef.current?.injectJavaScript(
      `if (window.setStreetMapLocation) { window.setStreetMapLocation(${latitude}, ${longitude}, ${radiusMeters}, ${showMarker}); } true;`
    );
  }, [coordinate?.latitude, coordinate?.longitude, radiusKm, showMarker]);

  useEffect(() => {
    if (mapLoadedRef.current) syncLocation();
  }, [syncLocation]);

  return (
    <WebView
      ref={webViewRef}
      source={{ html: STREET_MAP_HTML }}
      style={styles.map}
      originWhitelist={['*']}
      javaScriptEnabled
      onLoadEnd={() => {
        mapLoadedRef.current = true;
        syncLocation();
      }}
      onMessage={(event) => {
        if (!editable || !onLocationSelect) return;
        try {
          onLocationSelect(JSON.parse(event.nativeEvent.data));
        } catch (error) {
          console.warn('Unable to read selected map location:', error);
        }
      }}
    />
  );
};

const styles = StyleSheet.create({
  map: {
    flex: 1,
  },
});

export default StreetMap;
