/* motion-kit-v6 */
(function () {
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var SVG = "http://www.w3.org/2000/svg";
  var header = document.querySelector("[data-header]");
  function onScroll() { if (header) header.classList.toggle("is-scrolled", window.scrollY > 8); }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
  function svg(tag, attrs) {
    var node = document.createElementNS(SVG, tag);
    for (var key in attrs) node.setAttribute(key, attrs[key]);
    return node;
  }
  /* Lists, tables and inline elements cannot hold a decorative div or svg without becoming invalid. */
  function canHostLayer(el) { return !/^(UL|OL|DL|TABLE|THEAD|TBODY|TFOOT|TR|P|SPAN|A|BUTTON|LABEL|H1|H2|H3|H4|H5|H6|EM|STRONG|SMALL|PICTURE|IMG)$/.test(el.tagName); }
  function layer(el) {
    var div = document.createElement("div");
    div.className = "rp-loop-layer";
    div.setAttribute("aria-hidden", "true");
    el.insertBefore(div, el.firstChild);
    return div;
  }
  /* Code-guaranteed motion: when the page left a hook out, add a tasteful default. */
  function solid(color) { return color && !/^(transparent|rgba\([^)]*,\s*0\))$/.test(color); }
  function luminance(color) {
    var m = (color || "").match(/\d+(\.\d+)?/g);
    if (!m) return 1;
    return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
  }
  function saturation(color) {
    var m = (color || "").match(/\d+(\.\d+)?/g);
    if (!m) return 0;
    var hi = Math.max(+m[0], +m[1], +m[2]), lo = Math.min(+m[0], +m[1], +m[2]);
    return hi ? (hi - lo) / hi : 0;
  }
  /* The most saturated colour the site itself uses near the top: its brand accent. */
  function brandColor(root) {
    var best = null, score = 0.3;
    Array.prototype.slice.call(root.querySelectorAll("*"), 0, 400).forEach(function (el) {
      var style = getComputedStyle(el);
      [style.backgroundColor, style.color, style.borderTopColor].forEach(function (color) {
        if (!solid(color)) return;
        var light = luminance(color), sat = saturation(color);
        if (light > 0.12 && light < 0.85 && sat > score) { best = color; score = sat; }
      });
    });
    return best;
  }
  function blocks(root) {
    return Array.prototype.filter.call(root.children, function (el) { return el.tagName !== "SCRIPT" && el.offsetHeight > 0; });
  }
  function canStick(el) {
    for (var node = el.parentElement; node && node !== document.body; node = node.parentElement) {
      var style = getComputedStyle(node);
      if (/(hidden|auto|scroll)/.test(style.overflowY + style.overflowX)) return false;
    }
    return true;
  }
  (function auto() {
    var main = document.querySelector("main");
    if (!main) return;
    var mood = document.documentElement.getAttribute("data-motion") || "lively";
    var sections = blocks(main).filter(function (el) { return el.offsetHeight > 120; });
    var hero = sections[0];
    var grids = Array.prototype.filter.call(main.querySelectorAll("ul,ol,div,section"), function (el) {
      var display = getComputedStyle(el).display;
      return (display === "grid" || display === "flex") && blocks(el).length >= 3 && el.offsetWidth > 360;
    });
    if (!document.querySelector("[data-reveal],[data-stagger]")) {
      grids.forEach(function (grid) { if (!grid.closest("[data-stagger]") && grid !== hero) grid.setAttribute("data-stagger", "0.08"); });
      sections.slice(1).forEach(function (section) {
        var inner = blocks(section).length === 1 && blocks(section.firstElementChild).length ? section.firstElementChild : section;
        blocks(inner).forEach(function (child, index) {
          if (child.hasAttribute("data-stagger") || child.querySelector("[data-stagger]")) return;
          child.setAttribute("data-reveal", "");
          child.style.setProperty("--rp-delay", Math.min(index * 0.08, 0.4) + "s");
        });
      });
    }
    if (mood !== "calm" && !document.querySelector(".rp-tilt")) {
      grids.forEach(function (grid) {
        var cards = blocks(grid);
        var carded = cards.every(function (card) {
          var style = getComputedStyle(card);
          return card.querySelector("h2,h3,h4") && (parseFloat(style.borderTopWidth) > 0 || solid(style.backgroundColor) || style.boxShadow !== "none");
        });
        if (carded) cards.forEach(function (card) { card.classList.add("rp-tilt"); });
      });
    }
    var accent = brandColor(document.body);
    if (hero) {
      var cta = Array.prototype.find.call(hero.querySelectorAll("a,button"), function (el) { return solid(getComputedStyle(el).backgroundColor); });
      if (cta) {
        if (mood === "lively" && !document.querySelector(".rp-magnetic")) cta.classList.add("rp-magnetic");
        if (mood !== "calm" && !document.querySelector(".rp-shine")) cta.classList.add("rp-shine");
      }
    }
    var stacked = document.querySelector("[data-stack]");
    if (stacked) {
      var pageBg = getComputedStyle(document.body).backgroundColor;
      if (!solid(pageBg)) pageBg = getComputedStyle(document.documentElement).backgroundColor;
      if (!solid(pageBg)) pageBg = "rgb(255, 255, 255)";
      for (var next = stacked.nextElementSibling; next; next = next.nextElementSibling) {
        if (!solid(getComputedStyle(next).backgroundColor)) next.style.backgroundColor = pageBg;
      }
    }
    if (window.innerWidth >= 900 && !document.querySelector(".rp-sticky-media")) {
      var pinned = 0;
      Array.prototype.forEach.call(main.querySelectorAll("div,section,article"), function (row) {
        var kids = blocks(row);
        if (pinned >= 3 || kids.length !== 2) return;
        var display = getComputedStyle(row).display;
        if ((display !== "grid" && display !== "flex") || Math.abs(kids[0].getBoundingClientRect().top - kids[1].getBoundingClientRect().top) > 8) return;
        var media = kids.filter(function (kid) { return kid.querySelector("img,video") && kid.textContent.replace(/s+/g, "").length < 60; })[0];
        var text = kids[0] === media ? kids[1] : kids[0];
        if (media && text.offsetHeight > media.offsetHeight * 1.35 && canStick(media)) { media.classList.add("rp-sticky-media"); pinned++; }
      });
    }
  })();
  document.querySelectorAll(".rp-scribble").forEach(function (el) {
    if (el.querySelector(".rp-scribble__line")) return;
    var line = svg("svg", { "class": "rp-scribble__line", viewBox: "0 0 200 20", preserveAspectRatio: "none", "aria-hidden": "true", focusable: "false" });
    line.appendChild(svg("path", { d: "M3 13 C 45 5, 85 17, 125 9 S 182 6, 197 11", pathLength: "1" }));
    el.appendChild(line);
  });
  var loops = [];
  document.querySelectorAll("[data-loop]").forEach(function (el) {
    var kind = el.getAttribute("data-loop");
    if (el.getAttribute("data-loop-ready")) return;
    if (kind !== "marquee" && !canHostLayer(el)) return;
    el.setAttribute("data-loop-ready", "1");
    if (kind === "orbs") {
      var orbs = layer(el);
      for (var i = 0; i < 3; i++) { var orb = document.createElement("span"); orb.className = "rp-orb"; orbs.appendChild(orb); }
    } else if (kind === "ripple") {
      var rings = layer(el);
      for (var r = 0; r < 3; r++) { var ring = document.createElement("span"); ring.className = "rp-ripple"; rings.appendChild(ring); }
    } else if (kind === "pulse") {
      var beat = "M0 40 H210 L228 40 L240 14 L254 68 L268 22 L280 40 H330 L340 34 L350 40 H600";
      var wave = svg("svg", { "class": "rp-loop-pulse", viewBox: "0 0 600 80", preserveAspectRatio: "none", "aria-hidden": "true", focusable: "false" });
      wave.appendChild(svg("path", { "class": "rp-pulse-base", d: beat }));
      wave.appendChild(svg("path", { "class": "rp-pulse-trace", d: beat, pathLength: "1" }));
      el.appendChild(wave);
    } else if (kind === "marquee") {
      /* A moving ticker only where it has room; narrow screens keep the authored, wrapping list. */
      if (reduce || window.innerWidth < 900 || el.children.length < 2) return;
      var track;
      if (/^(UL|OL)$/.test(el.tagName)) {
        var frame = document.createElement("div");
        frame.className = "rp-marquee";
        el.parentNode.insertBefore(frame, el);
        frame.appendChild(el);
        track = el;
      } else {
        track = document.createElement("div");
        while (el.firstChild) track.appendChild(el.firstChild);
        el.appendChild(track);
        el.classList.add("rp-marquee");
      }
      track.classList.add("rp-marquee-track");
      if (!reduce) {
        Array.prototype.slice.call(track.children).forEach(function (child) {
          var copy = child.cloneNode(true);
          copy.setAttribute("aria-hidden", "true");
          copy.querySelectorAll("a,button,input,select,textarea,[tabindex]").forEach(function (node) { node.setAttribute("tabindex", "-1"); });
          track.appendChild(copy);
        });
      }
    } else if (kind === "dots") {
      var canvas = document.createElement("canvas");
      var holder = layer(el);
      holder.appendChild(canvas);
      canvas.style.width = "100%";
      canvas.style.height = "100%";
      var ctx = canvas.getContext("2d");
      var color = getComputedStyle(el).getPropertyValue("--rp-loop").trim() || getComputedStyle(el).color;
      var state = { el: el, running: !reduce, start: performance.now() };
      var draw = function (now) {
        var ratio = Math.min(window.devicePixelRatio || 1, 2);
        var w = holder.clientWidth, h = holder.clientHeight;
        if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = color;
        var gap = 22, t = ((now || 0) - state.start) / 1000;
        for (var y = gap / 2; y < h; y += gap) {
          for (var x = gap / 2; x < w; x += gap) {
            var wavePos = Math.sin(x * 0.018 + y * 0.012 - t * 1.1) * 0.5 + 0.5;
            ctx.globalAlpha = 0.08 + wavePos * 0.32;
            ctx.beginPath();
            ctx.arc(x, y, 0.9 + wavePos * 1.5, 0, 6.2832);
            ctx.fill();
          }
        }
        if (state.running && state.visible) requestAnimationFrame(draw);
      };
      state.draw = draw;
      loops.push(state);
      draw(state.start);
    }
    if (kind !== "dots") loops.push({ el: el });
  });
  if ("IntersectionObserver" in window && loops.length) {
    var loopObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        entry.target.classList.toggle("is-paused", !entry.isIntersecting);
        loops.forEach(function (loop) {
          if (loop.el !== entry.target || !loop.draw) return;
          var was = loop.visible;
          loop.visible = entry.isIntersecting && !document.hidden;
          if (loop.running && loop.visible && !was) requestAnimationFrame(loop.draw);
        });
      });
    });
    loops.forEach(function (loop) { loopObserver.observe(loop.el); });
    document.addEventListener("visibilitychange", function () {
      loops.forEach(function (loop) {
        loop.el.classList.toggle("is-paused", document.hidden);
        if (!loop.draw) return;
        var was = loop.visible;
        loop.visible = !document.hidden;
        if (loop.running && loop.visible && !was) requestAnimationFrame(loop.draw);
      });
    });
  }
  if (reduce || !("IntersectionObserver" in window)) return;
  document.documentElement.classList.add("rp-motion");
  document.querySelectorAll("[data-stagger]").forEach(function (group) {
    var step = parseFloat(group.getAttribute("data-stagger")) || 0.08;
    Array.prototype.forEach.call(group.children, function (child, index) {
      if (!child.hasAttribute("data-reveal")) child.setAttribute("data-reveal", "");
      child.style.setProperty("--rp-delay", Math.min(index * step, 0.6) + "s");
    });
  });
  function splitWords(el) {
    var label = el.textContent.replace(/\s+/g, " ").trim();
    if (!label) return [];
    var index = 0;
    function split(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var parts = child.textContent.split(/(\s+)/);
          var fragment = document.createDocumentFragment();
          parts.forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { fragment.appendChild(document.createTextNode(" ")); return; }
            var span = document.createElement("span");
            span.className = "rp-word";
            span.textContent = part;
            span.style.setProperty("--rp-delay", Math.min(index++ * 0.05, 0.8) + "s");
            fragment.appendChild(span);
          });
          node.replaceChild(fragment, child);
        } else if (child.nodeType === 1 && child.namespaceURI !== SVG && !child.classList.contains("rp-scribble")) {
          split(child);
        } else if (child.nodeType === 1 && child.classList.contains("rp-scribble")) {
          child.classList.add("rp-word");
          child.style.setProperty("--rp-delay", Math.min(index++ * 0.05, 0.8) + "s");
        }
      });
    }
    split(el);
    Array.prototype.forEach.call(el.children, function (child) { child.setAttribute("aria-hidden", "true"); });
    /* Screen readers get the whole sentence once; aria-label is not allowed on plain elements. */
    var spoken = document.createElement("span");
    spoken.className = "rp-sr";
    spoken.textContent = label;
    el.insertBefore(spoken, el.firstChild);
    return el.querySelectorAll(".rp-word");
  }
  document.querySelectorAll("[data-split]").forEach(splitWords);
  /* Headings rise in line by line. Auto: section headings that hold only text and simple emphasis. */
  var lineTargets = Array.prototype.slice.call(document.querySelectorAll("[data-lines]"));
  if (!lineTargets.length) lineTargets = Array.prototype.filter.call(document.querySelectorAll("main h2"), function (heading) {
    if (heading.closest("[data-split]") || heading.hasAttribute("data-reveal")) return false;
    return Array.prototype.every.call(heading.querySelectorAll("*"), function (child) { return /^(EM|STRONG|SPAN|B|I|MARK|BR)$/.test(child.tagName); });
  });
  lineTargets.forEach(function (el) {
    el.setAttribute("data-lines", "");
    var line = -1, top = null, inLine = 0;
    Array.prototype.forEach.call(splitWords(el), function (word) {
      var at = word.offsetTop;
      if (top === null || Math.abs(at - top) > 4) { line++; top = at; inLine = 0; }
      word.style.setProperty("--rp-delay", (line * 0.12 + inLine++ * 0.02).toFixed(2) + "s");
    });
  });
  document.querySelectorAll("svg[data-draw]").forEach(function (art) {
    art.querySelectorAll("path,circle,line,polyline,ellipse").forEach(function (shape) { shape.setAttribute("pathLength", "1"); });
  });
  function count(el) {
    var text = el.textContent;
    var match = text.match(/\d[\d,]*(?:\.\d+)?/);
    if (!match) return;
    var target = parseFloat(match[0].replace(/,/g, ""));
    var decimals = (match[0].split(".")[1] || "").length;
    var grouped = match[0].indexOf(",") > -1;
    var start = null;
    function frame(time) {
      if (start === null) start = time;
      var t = Math.min((time - start) / 1200, 1);
      var value = (target * (1 - Math.pow(1 - t, 3))).toFixed(decimals);
      if (grouped) value = Number(value).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
      el.textContent = text.replace(match[0], t < 1 ? value : match[0]);
      if (t < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      if (entry.target.hasAttribute("data-count")) count(entry.target);
      observer.unobserve(entry.target);
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
  document.querySelectorAll("[data-reveal],[data-split],[data-lines],[data-count],.rp-mark,.rp-scribble,.rp-kinetic,svg[data-draw]").forEach(function (el) { observer.observe(el); });
  document.querySelectorAll("[data-spotlight]").forEach(function (el) {
    el.addEventListener("pointermove", function (event) {
      var box = el.getBoundingClientRect();
      el.style.setProperty("--mx", event.clientX - box.left + "px");
      el.style.setProperty("--my", event.clientY - box.top + "px");
    });
  });
  if (finePointer) {
    document.querySelectorAll(".rp-tilt").forEach(function (el) {
      el.addEventListener("pointermove", function (event) {
        var box = el.getBoundingClientRect();
        var x = (event.clientX - box.left) / box.width - 0.5, y = (event.clientY - box.top) / box.height - 0.5;
        el.classList.add("is-tilting");
        el.style.transform = "perspective(900px) rotateX(" + (-y * 6).toFixed(2) + "deg) rotateY(" + (x * 6).toFixed(2) + "deg) translateY(-3px)";
      });
      el.addEventListener("pointerleave", function () { el.classList.remove("is-tilting"); el.style.transform = ""; });
    });
    document.querySelectorAll(".rp-magnetic").forEach(function (el) {
      el.addEventListener("pointermove", function (event) {
        var box = el.getBoundingClientRect();
        var x = event.clientX - box.left - box.width / 2, y = event.clientY - box.top - box.height / 2;
        el.classList.add("is-pulled");
        el.style.transform = "translate(" + (x * 0.18).toFixed(1) + "px," + (y * 0.28).toFixed(1) + "px)";
      });
      el.addEventListener("pointerleave", function () { el.classList.remove("is-pulled"); el.style.transform = ""; });
    });
    var depthLayers = Array.prototype.slice.call(document.querySelectorAll("[data-depth]"), 0, 8);
    if (depthLayers.length) {
      var scene = depthLayers[0].closest("section,header,main") || document.body;
      scene.addEventListener("pointermove", function (event) {
        var x = event.clientX / window.innerWidth - 0.5, y = event.clientY / window.innerHeight - 0.5;
        depthLayers.forEach(function (el) {
          var depth = Math.max(-1, Math.min(1, parseFloat(el.getAttribute("data-depth")) || 0.3));
          el.style.transform = "translate3d(" + (x * depth * -24).toFixed(1) + "px," + (y * depth * -24).toFixed(1) + "px,0)";
        });
      });
    }
  }
  /* Pinned showcase: a list of steps becomes a sticky scroll story on wide screens. */
  document.querySelectorAll("[data-showcase]").forEach(function (section) {
    var list = section.querySelector("ol,ul");
    if (!list || window.innerWidth < 900) return;
    var steps = Array.prototype.filter.call(list.children, function (item) { return item.querySelector("h3,h4"); });
    if (steps.length < 3) return;
    var stage = document.createElement("div");
    stage.className = "rp-showcase__stage";
    var index = document.createElement("div");
    index.className = "rp-showcase__index";
    index.setAttribute("aria-hidden", "true");
    steps.forEach(function (step) {
      step.setAttribute("data-step", "");
      var label = document.createElement("span");
      label.textContent = step.querySelector("h3,h4").textContent.replace(/\s+/g, " ").trim();
      index.appendChild(label);
    });
    var bar = document.createElement("div");
    bar.className = "rp-showcase__progress";
    bar.setAttribute("aria-hidden", "true");
    list.parentNode.insertBefore(stage, list);
    stage.appendChild(index);
    stage.appendChild(list);
    stage.appendChild(bar);
    list.classList.add("rp-showcase__list");
    section.classList.add("rp-showcase-on");
    /* Sticky only works inside its own container, so that container gets the scroll length. */
    var host = stage.parentNode;
    host.classList.add("rp-showcase-host");
    host.style.setProperty("--rp-steps", steps.length);
    var labels = index.children, busy = false;
    var update = function () {
      var box = host.getBoundingClientRect();
      var progress = Math.max(0, Math.min(1, -box.top / Math.max(host.offsetHeight - window.innerHeight, 1)));
      var active = Math.min(steps.length - 1, Math.floor(progress * steps.length));
      var local = progress * steps.length - active;
      steps.forEach(function (step, i) { step.classList.toggle("is-active", i === active); labels[i].classList.toggle("is-active", i === active); });
      section.style.setProperty("--rp-showcase", progress.toFixed(3));
      steps[active].style.setProperty("--rp-local", local.toFixed(3));
      busy = false;
    };
    window.addEventListener("scroll", function () { if (!busy) { busy = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  });
  /* Timelines fill their line as they scroll through the viewport. */
  var timelines = Array.prototype.slice.call(document.querySelectorAll(".rp-timeline"));
  if (timelines.length) {
    var filling = false;
    var fill = function () {
      timelines.forEach(function (line) {
        var box = line.getBoundingClientRect();
        var progress = Math.max(0, Math.min(1, (window.innerHeight * 0.75 - box.top) / Math.max(box.height, 1)));
        line.style.setProperty("--rp-progress", progress.toFixed(3));
      });
      filling = false;
    };
    window.addEventListener("scroll", function () { if (!filling) { filling = true; requestAnimationFrame(fill); } }, { passive: true });
    fill();
  }
  var stackHero = document.querySelector("[data-stack]");
  if (stackHero) {
    var stackStart = stackHero.getBoundingClientRect().top + window.scrollY, stacking = false;
    var lift = function () {
      var progress = Math.max(0, Math.min(1, (window.scrollY - stackStart) / Math.max(stackHero.offsetHeight, 1)));
      stackHero.style.setProperty("--rp-stack", progress.toFixed(3));
      stacking = false;
    };
    window.addEventListener("scroll", function () { if (!stacking) { stacking = true; requestAnimationFrame(lift); } }, { passive: true });
    lift();
  }
  var pans = Array.prototype.slice.call(document.querySelectorAll("img[data-pan]"), 0, 12);
  if (pans.length) {
    var panning = false;
    var pan = function () {
      pans.forEach(function (img) {
        var box = img.getBoundingClientRect();
        if (box.bottom < 0 || box.top > window.innerHeight) return;
        var progress = Math.max(0, Math.min(1, (window.innerHeight - box.top) / (window.innerHeight + box.height)));
        img.style.objectPosition = "50% " + (30 + progress * 40).toFixed(1) + "%";
      });
      panning = false;
    };
    window.addEventListener("scroll", function () { if (!panning) { panning = true; requestAnimationFrame(pan); } }, { passive: true });
    pan();
  }
  var parallax = Array.prototype.slice.call(document.querySelectorAll("[data-parallax]"), 0, 6);
  if (parallax.length) {
    var ticking = false;
    var move = function () {
      var narrow = window.innerWidth < 700 ? 0.5 : 1;
      parallax.forEach(function (el) {
        var speed = Math.max(-0.5, Math.min(0.5, parseFloat(el.getAttribute("data-parallax")) || 0.15));
        var box = el.getBoundingClientRect();
        if (box.bottom < -200 || box.top > window.innerHeight + 200) return;
        var limit = Math.min(120, Math.abs(speed) * 400) * narrow;
        var offset = Math.max(-limit, Math.min(limit, (box.top + box.height / 2 - window.innerHeight / 2) * -speed * narrow));
        el.style.transform = "translate3d(0," + offset.toFixed(1) + "px,0)";
      });
      ticking = false;
    };
    window.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(move);
    }, { passive: true });
    move();
  }
})();
