// Bản đồ có xe: Google Maps khi có khoá, không thì dùng bản đồ dự phòng (Leaflet + OpenStreetMap).
// Hai loại dùng chung một bộ lệnh để giao diện không phải biết đang chạy loại nào.
(function (root) {
  const START = { lat: 11.2, lng: 107.35 };
  const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  // Toạ độ điểm ảnh theo phép chiếu Mercator, dùng chung cho cả hai loại bản đồ.
  function toPx(p, zoom) {
    const size = 256 * Math.pow(2, zoom);
    const s = Math.min(Math.max(Math.sin(p.lat * Math.PI / 180), -0.9999), 0.9999);
    return { x: (p.lng + 180) / 360 * size, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size };
  }

  let loading = null;
  function loadGoogle(key) {
    if (root.google && root.google.maps && root.google.maps.Map) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise((done, fail) => {
      const timer = setTimeout(() => fail(new Error('google-timeout')), 12000);
      root.sanSangGoogle = () => { clearTimeout(timer); done(); };
      const s = document.createElement('script');
      s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(key) + '&v=weekly&language=vi&region=VN&loading=async&callback=sanSangGoogle';
      s.async = true;
      s.onerror = () => { clearTimeout(timer); fail(new Error('google-load')); };
      document.head.append(s);
    }).catch((e) => { loading = null; throw e; });
    return loading;
  }

  function box(node) {
    const inner = document.createElement('div');
    inner.style.cssText = 'width:100%;height:100%';
    node.replaceChildren(inner);
    return inner;
  }

  function googleMap(node, { onClick, onZoom }) {
    const G = root.google.maps;
    const inner = box(node);
    const map = new G.Map(inner, { center: START, zoom: 8, gestureHandling: 'greedy', mapTypeControl: false, streetViewControl: false, clickableIcons: false });
    const info = new G.InfoWindow();
    // Lớp nhỏ để đặt chấm xe và tên điểm dừng bằng HTML lên Google Maps.
    class Tag extends G.OverlayView {
      constructor(p, content, z) { super(); this.p = p; this.content = content; this.z = z; this.setMap(map); }
      onAdd() {
        this.div = document.createElement('div');
        this.div.style.cssText = 'position:absolute;width:0;height:0;z-index:' + this.z;
        this.div.append(this.content);
        this.getPanes().overlayMouseTarget.append(this.div);
      }
      draw() {
        const at = this.getProjection().fromLatLngToDivPixel(new G.LatLng(this.p.lat, this.p.lng));
        if (at && this.div) { this.div.style.left = at.x + 'px'; this.div.style.top = at.y + 'px'; }
      }
      onRemove() { if (this.div) this.div.remove(); }
    }
    let items = [], pin = null;
    if (onClick) map.addListener('click', (e) => onClick({ lat: e.latLng.lat(), lng: e.latLng.lng() }));
    if (onZoom) map.addListener('zoom_changed', onZoom);
    return {
      clear() { items.forEach((i) => i.setMap(null)); items = []; },
      line(pts, { color, weight, opacity = 1, dash }) {
        items.push(new G.Polyline({
          map, path: pts.map((p) => ({ lat: p[0], lng: p[1] })), clickable: false, strokeColor: color, strokeWeight: weight, strokeOpacity: dash ? 0 : opacity,
          icons: dash ? [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: opacity, strokeColor: color, scale: weight }, offset: '0', repeat: '18px' }] : []
        }));
      },
      stop(p, name) {
        const e = document.createElement('div');
        e.className = 'gstop';
        const label = document.createElement('span');
        label.textContent = name;
        e.append(document.createElement('i'), label);
        items.push(new Tag(p, e, 1));
      },
      car(p, { size, dx, dy, node: dot, title, popup, top }) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'gcar';
        b.title = title;
        b.setAttribute('aria-label', title);
        b.style.left = dx - size / 2 + 'px';
        b.style.top = dy - size / 2 + 'px';
        b.append(dot);
        G.OverlayView.preventMapHitsAndGesturesFrom(b);
        b.addEventListener('click', () => {
          info.setOptions({ content: popup, position: p, pixelOffset: new G.Size(dx, dy - size / 2) });
          info.open(map);
        });
        items.push(new Tag(p, b, top ? 1000 : 10));
      },
      dot(p) {
        if (pin) { pin.setMap(null); pin = null; }
        if (p) pin = new G.Marker({ map, position: p });
      },
      view(p, zoom) { map.setCenter(p); map.setZoom(zoom); },
      fit(pts, most) {
        const b = new G.LatLngBounds();
        pts.forEach((p) => b.extend({ lat: p[0], lng: p[1] }));
        map.setOptions({ maxZoom: most });
        map.fitBounds(b, 44);
        G.event.addListenerOnce(map, 'idle', () => map.setOptions({ maxZoom: null }));
      },
      has(p) { const b = map.getBounds(); return !b || b.contains(p); },
      px: (p) => toPx(p, map.getZoom()),
      resize() {},
      destroy() { inner.remove(); }
    };
  }

  function spareMap(node, { onClick, onZoom, tiles }) {
    if (!root.L) { node.textContent = 'Chưa tải được bản đồ. Danh sách bên dưới vẫn dùng được.'; return null; }
    const L = root.L;
    const map = L.map(box(node)).setView([START.lat, START.lng], 8);
    if (tiles) L.tileLayer(TILES, { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    const layer = L.layerGroup().addTo(map);
    let pin = null;
    if (onClick) map.on('click', (e) => onClick({ lat: e.latlng.lat, lng: e.latlng.wrap().lng }));
    if (onZoom) map.on('zoomend', onZoom);
    return {
      clear() { layer.clearLayers(); },
      line(pts, { color, weight, opacity = 1, dash }) { L.polyline(pts, { color, weight, opacity, dashArray: dash ? '6 8' : null }).addTo(layer); },
      stop(p, name) {
        const label = document.createElement('span');
        label.textContent = name;
        L.circleMarker([p.lat, p.lng], { radius: 6, color: '#1f5c55', fillColor: '#fff', fillOpacity: 1 })
          .bindTooltip(label, { permanent: true, direction: 'bottom', className: 'stopname', offset: [0, 6] }).addTo(layer);
      },
      car(p, { size, dx, dy, node: dot, title, popup, top }) {
        L.marker([p.lat, p.lng], {
          title, zIndexOffset: top ? 1000 : 0,
          icon: L.divIcon({ className: '', iconSize: [size, size], iconAnchor: [size / 2 - dx, size / 2 - dy], popupAnchor: [dx, dy - size / 2], html: dot })
        }).bindPopup(popup).addTo(layer);
      },
      dot(p) {
        if (pin) { pin.remove(); pin = null; }
        if (p) pin = L.circleMarker([p.lat, p.lng], { radius: 10, color: '#fff', weight: 3, fillColor: '#c2571a', fillOpacity: 1 }).addTo(map);
      },
      view(p, zoom) { map.setView([p.lat, p.lng], zoom); },
      fit(pts, most) { map.fitBounds(pts, { padding: [44, 44], maxZoom: most, animate: false }); },
      has: (p) => map.getBounds().contains([p.lat, p.lng]),
      px: (p) => toPx(p, map.getZoom()),
      resize() { map.invalidateSize(); },
      destroy() { map.remove(); node.replaceChildren(); }
    };
  }

  const validKey = (k) => /^[\w.-]{20,120}$/.test(k);
  const exported = { toPx, loadGoogle, googleMap, spareMap, validKey };
  if (typeof module !== 'undefined') module.exports = exported;
  else root.BanDo = exported;
})(typeof window !== 'undefined' ? window : globalThis);
