const boroughSelect = document.querySelector("#neighbourhood_group");
const neighbourhoodSelect = document.querySelector("#neighbourhood");
const form = document.querySelector("#prediction-form");
const errorMessage = document.querySelector("#form-error");
const submitButton = form.querySelector('button[type="submit"]');
const globeLoading = document.querySelector("#globe-loading");
const numberFormat = new Intl.NumberFormat("en-US");

let metadata;
let globe;
let selectedBorough;
let boroughPoints = [];

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function setNeighbourhoods(borough, preferredNeighbourhood) {
  const places = metadata.neighbourhoods[borough] || [];
  neighbourhoodSelect.replaceChildren(...places.map((place) => {
    const option = document.createElement("option");
    option.value = place.name;
    option.textContent = place.name;
    return option;
  }));
  const selected = places.find((place) => place.name === preferredNeighbourhood) || places[0];
  if (selected) {
    neighbourhoodSelect.value = selected.name;
    setCoordinates(selected);
  }
}

function setCoordinates(place) {
  document.querySelector("#latitude").value = place.latitude;
  document.querySelector("#longitude").value = place.longitude;
}

function chooseBorough(borough, preferredNeighbourhood) {
  selectedBorough = borough;
  boroughSelect.value = borough;
  document.querySelectorAll(".borough-card").forEach((button) => {
    const active = button.dataset.borough === borough;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const point = boroughPoints.find((item) => item.group === borough);
  if (point && globe) {
    if (globe.centerOnBorough) globe.centerOnBorough(borough);
    else globe.pointOfView({ lat: point.lat, lng: point.lng, altitude: 1.45 }, 900);
  }
  setNeighbourhoods(borough, preferredNeighbourhood);
}

function renderBoroughControls() {
  const strip = document.querySelector("#borough-strip");
  strip.replaceChildren(...metadata.boroughs.map((borough, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "borough-card";
    button.dataset.borough = borough.name;
    button.setAttribute("aria-pressed", "false");
    button.innerHTML = `<span class="borough-card-top"><span class="borough-name"></span><span class="borough-tag">0${index + 1}</span></span><span class="borough-stat"><b>${numberFormat.format(borough.listings)}</b> listings</span>`;
    button.querySelector(".borough-name").textContent = borough.name;
    button.addEventListener("click", () => chooseBorough(borough.name));
    return button;
  }));
}

function initialiseCanvasGlobe() {
  const container = document.querySelector("#globe");
  const canvas = document.createElement("canvas");
  canvas.className = "atlas-canvas";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Interactive 3D globe showing New York City borough listing locations");
  container.replaceChildren(canvas);
  const context = canvas.getContext("2d");
  if (!context) {
    globeLoading.textContent = "Interactive globe could not be rendered";
    return;
  }

  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let rotationLongitude = -74;
  let rotationLatitude = 12;
  let zoom = 1;
  let dragging = false;
  let moved = false;
  let lastX = 0;
  let lastY = 0;
  let pointerX = -1000;
  let pointerY = -1000;

  const landmasses = [
    [[72,-168],[70,-140],[62,-132],[57,-128],[54,-125],[49,-123],[45,-124],[42,-123],[38,-123],[34,-119],[32,-117],[28,-112],[24,-110],[22,-106],[18,-103],[15,-96],[19,-88],[22,-86],[20,-82],[25,-80],[28,-82],[30,-81],[33,-78],[36,-75],[40,-73],[44,-67],[48,-64],[52,-56],[58,-61],[61,-65],[66,-66],[69,-79],[72,-93],[70,-108],[73,-123],[72,-145]],
    [[12,-81],[9,-77],[3,-78],[-3,-80],[-7,-78],[-12,-77],[-17,-72],[-22,-70],[-27,-71],[-34,-72],[-40,-74],[-49,-75],[-55,-68],[-52,-62],[-45,-64],[-39,-61],[-34,-54],[-28,-49],[-22,-44],[-15,-39],[-8,-35],[-2,-44],[4,-52],[8,-60],[11,-69]],
    [[70,-25],[66,-20],[62,-22],[59,-30],[63,-42],[68,-48],[73,-42],[76,-32]],
    [[72,-10],[69,10],[64,28],[60,38],[55,42],[51,34],[48,30],[45,37],[41,41],[37,36],[34,30],[36,23],[40,15],[44,8],[47,2],[52,-5],[57,-8],[62,-7],[67,-12]],
    [[36,-17],[33,-7],[35,10],[37,25],[34,33],[31,34],[28,44],[20,51],[11,50],[4,43],[-1,42],[-8,40],[-16,39],[-23,35],[-31,31],[-35,24],[-34,18],[-29,15],[-22,14],[-17,12],[-12,14],[-5,12],[3,9],[5,2],[4,-5],[7,-12],[13,-17],[20,-17],[27,-14],[32,-10]],
    [[55,42],[58,57],[55,71],[51,79],[53,92],[49,104],[45,115],[40,121],[35,129],[30,131],[25,122],[20,111],[15,108],[9,108],[5,104],[1,104],[1,110],[8,117],[16,121],[22,116],[25,109],[31,105],[36,98],[41,89],[45,80],[49,69],[53,60]],
    [[30,48],[25,57],[20,59],[13,54],[10,49],[15,43],[22,43],[26,47]],
    [[-11,113],[-17,122],[-22,129],[-27,135],[-34,138],[-39,145],[-38,151],[-32,153],[-25,151],[-19,147],[-15,139],[-12,128]],
    [[-35,17],[-34,25],[-29,31],[-25,33],[-22,30],[-25,24],[-30,18]],
  ];

  function resize() {
    const bounds = container.getBoundingClientRect();
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    width = bounds.width;
    height = bounds.height;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  }

  function project(latitude, longitude, radius, centerX, centerY) {
    const lat = latitude * Math.PI / 180;
    const lon = (longitude - rotationLongitude) * Math.PI / 180;
    const tilt = rotationLatitude * Math.PI / 180;
    const depth = Math.sin(lat) * Math.sin(tilt) + Math.cos(lat) * Math.cos(lon) * Math.cos(tilt);
    return {
      x: centerX + radius * Math.cos(lat) * Math.sin(lon),
      y: centerY - radius * (Math.sin(lat) * Math.cos(tilt) - Math.cos(lat) * Math.cos(lon) * Math.sin(tilt)),
      depth,
    };
  }

  function draw() {
    if (!width || !height) return;
    context.clearRect(0, 0, width, height);
    const centerX = width * .5;
    const centerY = height * .48;
    const radius = Math.min(width * .215, height * .425) * zoom;
    const sphere = context.createRadialGradient(centerX - radius * .31, centerY - radius * .42, radius * .08, centerX, centerY, radius * 1.12);
    sphere.addColorStop(0, "#47716d");
    sphere.addColorStop(.52, "#24474d");
    sphere.addColorStop(1, "#101e2b");
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, Math.PI * 2);
    context.fillStyle = sphere;
    context.fill();
    context.save();
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, Math.PI * 2);
    context.clip();

    const glow = context.createRadialGradient(centerX - radius * .35, centerY - radius * .45, radius * .08, centerX, centerY, radius);
    glow.addColorStop(0, "rgba(201,239,116,.15)");
    glow.addColorStop(.58, "rgba(127,190,170,.04)");
    glow.addColorStop(1, "rgba(8,19,29,.28)");
    context.fillStyle = glow;
    context.fillRect(centerX - radius, centerY - radius, radius * 2, radius * 2);

    context.lineWidth = .7;
    context.strokeStyle = "rgba(183,218,206,.13)";
    for (let latitude = -60; latitude <= 60; latitude += 30) {
      context.beginPath();
      let active = false;
      for (let longitude = -180; longitude <= 180; longitude += 3) {
        const point = project(latitude, longitude, radius, centerX, centerY);
        if (point.depth > 0) {
          if (!active) context.moveTo(point.x, point.y);
          else context.lineTo(point.x, point.y);
          active = true;
        } else {
          active = false;
        }
      }
      context.stroke();
    }
    for (let longitude = -180; longitude < 180; longitude += 30) {
      context.beginPath();
      let active = false;
      for (let latitude = -88; latitude <= 88; latitude += 2) {
        const point = project(latitude, longitude, radius, centerX, centerY);
        if (point.depth > 0) {
          if (!active) context.moveTo(point.x, point.y);
          else context.lineTo(point.x, point.y);
          active = true;
        } else {
          active = false;
        }
      }
      context.stroke();
    }

    landmasses.forEach((landmass) => {
      const visible = landmass.map(([latitude, longitude]) => project(latitude, longitude, radius, centerX, centerY))
        .filter((point) => point.depth > 0);
      if (visible.length < 3) return;
      context.beginPath();
      context.moveTo(visible[0].x, visible[0].y);
      visible.slice(1).forEach((point) => context.lineTo(point.x, point.y));
      context.closePath();
      context.fillStyle = "rgba(163,190,151,.37)";
      context.fill();
      context.strokeStyle = "rgba(205,219,168,.38)";
      context.lineWidth = .8;
      context.stroke();
    });

    boroughPoints.forEach((borough) => {
      const point = project(borough.lat, borough.lng, radius, centerX, centerY);
      if (point.depth <= 0) return;
      const isSelected = borough.group === selectedBorough;
      const pulse = isSelected ? 1 + Math.sin(Date.now() / 400) * .18 : 1;
      const dotSize = (isSelected ? 4.3 : 2.8) * pulse;
      context.beginPath();
      context.arc(point.x, point.y, dotSize * 2.8, 0, Math.PI * 2);
      context.fillStyle = isSelected ? "rgba(201,239,116,.12)" : `${borough.color}25`;
      context.fill();
      context.beginPath();
      context.arc(point.x, point.y, dotSize, 0, Math.PI * 2);
      context.fillStyle = borough.color;
      context.fill();
      if (isSelected) {
        context.beginPath();
        context.arc(point.x, point.y, dotSize + 4, 0, Math.PI * 2);
        context.strokeStyle = "rgba(201,239,116,.62)";
        context.lineWidth = 1;
        context.stroke();
      }
    });

    const nyc = project(40.72, -73.95, radius, centerX, centerY);
    if (nyc.depth > 0) {
      context.beginPath();
      context.arc(nyc.x, nyc.y, 3, 0, Math.PI * 2);
      context.fillStyle = "#fff4d8";
      context.fill();
    }
    context.restore();

    const edge = context.createRadialGradient(centerX - radius * .24, centerY - radius * .36, radius * .55, centerX, centerY, radius * 1.12);
    edge.addColorStop(.7, "rgba(127,191,169,0)");
    edge.addColorStop(1, "rgba(116,173,170,.35)");
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, Math.PI * 2);
    context.strokeStyle = edge;
    context.lineWidth = 1.4;
    context.stroke();

    if (!dragging) rotationLongitude += .0017;
    requestAnimationFrame(draw);
  }

  function centerOnBorough(name) {
    const borough = boroughPoints.find((point) => point.group === name);
    if (!borough) return;
    rotationLongitude = borough.lng;
    rotationLatitude = borough.lat;
  }

  canvas.addEventListener("pointerdown", (event) => {
    dragging = true;
    moved = false;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    const bounds = canvas.getBoundingClientRect();
    pointerX = event.clientX - bounds.left;
    pointerY = event.clientY - bounds.top;
    if (!dragging) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    moved ||= Math.abs(dx) + Math.abs(dy) > 2;
    rotationLongitude -= dx / Math.max(1, width) * 150;
    rotationLatitude = Math.max(-75, Math.min(75, rotationLatitude + dy / Math.max(1, height) * 130));
    lastX = event.clientX;
    lastY = event.clientY;
  });
  canvas.addEventListener("pointerup", () => {
    dragging = false;
    if (moved) return;
    const radius = Math.min(width * .215, height * .425) * zoom;
    const centerX = width * .5;
    const centerY = height * .48;
    const nearest = boroughPoints.map((borough) => ({
      borough,
      point: project(borough.lat, borough.lng, radius, centerX, centerY),
    })).filter(({ point }) => point.depth > 0)
      .sort((a, b) => Math.hypot(a.point.x - pointerX, a.point.y - pointerY) - Math.hypot(b.point.x - pointerX, b.point.y - pointerY))[0];
    if (nearest && Math.hypot(nearest.point.x - pointerX, nearest.point.y - pointerY) < 20) {
      chooseBorough(nearest.borough.group);
    }
  });
  canvas.addEventListener("pointerleave", () => {
    pointerX = -1000;
    pointerY = -1000;
  });
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoom = Math.max(.78, Math.min(1.42, zoom * (event.deltaY < 0 ? 1.06 : .94)));
  }, { passive: false });
  document.querySelector("#zoom-in").addEventListener("click", () => {
    zoom = Math.min(1.42, zoom * 1.14);
  });
  document.querySelector("#zoom-out").addEventListener("click", () => {
    zoom = Math.max(.78, zoom / 1.14);
  });
  document.querySelector("#reset-view").addEventListener("click", () => {
    rotationLongitude = -74;
    rotationLatitude = 12;
    zoom = 1;
  });
  window.addEventListener("resize", resize);
  resize();
  globeLoading.remove();
  draw();
  globe = { centerOnBorough };
}

function initialiseGlobe() {
  const colorByBorough = ["#c9ef74", "#e59a65", "#83b8b2", "#dbbd79", "#a9a9dc"];
  boroughPoints = metadata.boroughs.map((borough, index) => ({
    lat: borough.latitude,
    lng: borough.longitude,
    size: Math.max(0.13, Math.sqrt(borough.listings / 1000) * 0.045),
    color: colorByBorough[index % colorByBorough.length],
    label: `${borough.name} · ${numberFormat.format(borough.listings)} listings`,
    group: borough.name,
  }));

  initialiseCanvasGlobe();
}

function renderPrediction(result) {
  document.querySelector("#result-empty").hidden = true;
  const panel = document.querySelector("#result-content");
  panel.hidden = false;
  document.querySelector("#prediction-label").textContent = result.predicted_room_type;
  const confidence = Math.max(...result.probabilities);
  const percent = Math.round(confidence * 100);
  document.querySelector("#confidence-value").textContent = `${percent}%`;
  requestAnimationFrame(() => {
    document.querySelector("#confidence-bar").style.width = `${percent}%`;
  });

  const rows = metadata.room_types.map((label, index) => ({
    label,
    value: result.probabilities[index] ?? 0,
  })).sort((a, b) => b.value - a.value);
  document.querySelector("#probability-list").replaceChildren(...rows.map((row) => {
    const item = document.createElement("div");
    item.className = "probability-row";
    item.innerHTML = `<span></span><b></b><div class="probability-mini"><i></i></div>`;
    item.querySelector("span").textContent = row.label;
    item.querySelector("b").textContent = `${Math.round(row.value * 100)}%`;
    item.querySelector("i").style.width = `${Math.max(0, Math.min(100, row.value * 100))}%`;
    return item;
  }));
}

async function loadMetadata() {
  try {
    const response = await fetch("/metadata");
    if (!response.ok) throw new Error(`Metadata request failed (${response.status}).`);
    metadata = await response.json();
    renderBoroughControls();
    boroughSelect.replaceChildren(...metadata.boroughs.map((borough) => {
      const option = document.createElement("option");
      option.value = borough.name;
      option.textContent = borough.name;
      return option;
    }));
    boroughSelect.addEventListener("change", () => chooseBorough(boroughSelect.value));
    neighbourhoodSelect.addEventListener("change", () => {
      const selected = metadata.neighbourhoods[boroughSelect.value]
        .find((place) => place.name === neighbourhoodSelect.value);
      if (selected) setCoordinates(selected);
    });
    chooseBorough("Manhattan");
    initialiseGlobe();
  } catch (error) {
    showError(`Could not load NYC listing data. ${error.message}`);
    globeLoading.textContent = "NYC atlas data unavailable";
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorMessage.hidden = true;
  submitButton.disabled = true;
  submitButton.querySelector("span:first-child").textContent = "Reading listing…";
  try {
    const payload = Object.fromEntries(new FormData(form).entries());
    for (const key of ["latitude", "longitude", "price", "reviews_per_month"]) {
      payload[key] = Number(payload[key]);
    }
    for (const key of ["minimum_nights", "number_of_reviews", "calculated_host_listings_count", "availability_365"]) {
      payload[key] = Number.parseInt(payload[key], 10);
    }
    const response = await fetch("/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) {
      const details = Array.isArray(result.detail)
        ? result.detail.map((issue) => `${issue.loc.slice(-1)[0]}: ${issue.msg}`).join(" · ")
        : result.detail || "The prediction request could not be completed.";
      throw new Error(details);
    }
    renderPrediction(result);
  } catch (error) {
    showError(error.message || "Prediction failed. Check the listing details and try again.");
  } finally {
    submitButton.disabled = false;
    submitButton.querySelector("span:first-child").textContent = "Predict room type";
  }
});

loadMetadata();
