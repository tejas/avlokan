/* Enhancement only. The page is complete without any of this.
   Everything is kept in localStorage; there is no account and no server. */
(function () {
  "use strict";
  var page = location.pathname;
  var blocks = [].slice.call(document.querySelectorAll(".block[data-start]"));
  var holder = document.querySelector(".video[data-youtube]");
  var player = null, timer = null;

  /* ---- 1. the player, built when it is asked for ----------------------------
     Two things were wrong here. The iframe was created as soon as the page
     opened, so every visit contacted YouTube whether or not anyone pressed
     play — the opposite of what the comment claimed. And `enablejsapi=1` was
     passed without the `origin` parameter it requires, which is what makes a
     player refuse to start and show "This video is unavailable" over a video
     that is public and embeddable.

     Now nothing is requested until the play button is pressed, and the
     parameters are complete when it is. */
  /* youtube-nocookie sets no tracking cookie until playback starts. It is
     occasionally stricter than the ordinary host about what it will play; if
     a recording refuses to start, change this to "www.youtube.com". */
  var EMBED_HOST = "www.youtube-nocookie.com";

  function embedUrl(id) {
    /* As few parameters as the page can get away with. `enablejsapi` is only
       needed to drive a synced transcript, and it drags `origin` along with
       it — 1324 of 1337 pages have no transcript and were asking for both for
       nothing, which is what stopped their recordings from playing. */
    var src = "https://" + EMBED_HOST + "/embed/" + id + "?rel=0&playsinline=1";
    /* enablejsapi drives the synced transcript and is also the only way to
       hear that a recording was refused. It requires `origin` alongside it;
       a page opened from disk has an origin of "null", which YouTube rejects,
       so both are left off there and the player is simply left alone. */
    if (location.origin && location.origin !== "null") {
      src += "&enablejsapi=1&origin=" + encodeURIComponent(location.origin);
    }
    return src;
  }

  /* Built through YouTube's own API when it is available, because that is the
     only thing that reports a refusal. Without the API — blocked, offline,
     opened from disk — a plain iframe is used instead and the page is exactly
     as it was before. */
  var apiReady = false;

  /* ---- the dock -------------------------------------------------------------
     The player is never a child of the page content. Moving an iframe in the
     DOM reloads it, so anything that re-parents the player stops the
     recording — which is exactly what carrying it to the next sitting would
     do. Instead it lives in one element at the end of <body> and is put over
     the placeholder in the page, which the stylesheet keeps sticky by itself.
     Navigating swaps the page around it and never touches it. */
  var dock = document.getElementById("dock");
  if (!dock) {
    dock = document.createElement("div");
    dock.id = "dock";
    dock.hidden = true;
    document.body.appendChild(dock);
  }
  var floating = false, ticking = false, playingId = null;

  function place() {
    ticking = false;
    if (dock.hidden) return;
    if (floating || !holder || !document.contains(holder)) {
      dock.classList.add("afloat");
      dock.style.cssText = "";
      return;
    }
    var box = holder.getBoundingClientRect();
    /* The placeholder has scrolled away entirely — let go and float. */
    if (box.bottom < 8 || box.top > window.innerHeight - 8) {
      dock.classList.add("afloat");
      dock.style.cssText = "";
      return;
    }
    dock.classList.remove("afloat");
    dock.style.cssText = "position:fixed;left:" + box.left + "px;top:" + box.top +
                         "px;width:" + box.width + "px;height:" + box.height + "px";
  }

  function reposition() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(place);
  }
  window.addEventListener("scroll", reposition, { passive: true });
  window.addEventListener("resize", reposition, { passive: true });

  function dockChrome(title, href) {
    var bar = document.createElement("p");
    bar.className = "dock-bar";
    bar.innerHTML = '<a class="dock-title" href="' + href + '"></a>' +
                    '<button type="button" class="dock-close" ' +
                    'aria-label="Close the recording">&times;</button>';
    bar.querySelector(".dock-title").textContent = title;
    bar.querySelector(".dock-close").addEventListener("click", stop);
    return bar;
  }

  function stop() {
    try { if (player && player.destroy) player.destroy(); } catch (err) {}
    player = null;
    playingId = null;
    clearInterval(timer);
    dock.hidden = true;
    dock.innerHTML = "";
    dock.classList.remove("afloat");
    dock.style.cssText = "";
    if (holder) holder.classList.remove("is-playing");
  }

  /* The audio-only player. Only one of the two plays at a time. */
  function audioEl() { return document.querySelector("audio.listen-audio"); }
  document.addEventListener("play", function (ev) {
    if (ev.target && ev.target.classList && ev.target.classList.contains("listen-audio") &&
        playingId) stop();
  }, true);

  /* ---- Follow along: the transcript as lyrics ------------------------------
     Built from the lines already on the page. The audio element stays where
     it is and keeps playing; this is a second face for it. A line's moment in
     the audio is its transcript time plus data-offset. */
  function clock(s) {
    s = Math.max(0, Math.floor(s || 0));
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (x < 10 ? "0" : "") + x;
  }

  function openFollow() {
    var au = audioEl(), box = document.querySelector(".listen");
    var src = [].slice.call(document.querySelectorAll(".block[data-start]"));
    if (!au || !box || !src.length || document.querySelector(".np")) return;
    var off = parseFloat(au.getAttribute("data-offset")) || 0;
    var opener = document.activeElement;
    var ov = document.createElement("div");
    ov.className = "np";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", "Follow along");
    var art = box.getAttribute("data-art");
    ov.innerHTML =
      '<div class="np-top">' + (art ? '<img class="np-art" alt="" src="' + art + '">' : "") +
      '<div class="np-who"><strong></strong><span></span></div>' +
      '<button type="button" class="np-close" aria-label="Close">&times;</button></div>' +
      '<div class="np-lines" lang="hi"></div>' +
      '<div class="np-bar"><time class="np-t">0:00</time>' +
      '<input class="np-seek" type="range" min="0" max="1" step="1" value="0" aria-label="Position">' +
      '<time class="np-d">0:00</time><div class="np-btns">' +
      '<button type="button" class="np-back" aria-label="Back 15 seconds">&minus;15</button>' +
      '<button type="button" class="np-pp">Play</button>' +
      '<button type="button" class="np-fwd" aria-label="Forward 15 seconds">+15</button></div></div>';
    ov.querySelector("strong").textContent = box.getAttribute("data-title") || "";
    ov.querySelector(".np-who span").textContent = box.getAttribute("data-sub") || "";
    var list = ov.querySelector(".np-lines");
    var lines = src.map(function (b) {
      var p = document.createElement("p");
      p.className = "np-line";
      p.setAttribute("data-at", b.getAttribute("data-start"));
      var w = b.querySelector(".w");
      p.innerHTML = w ? w.innerHTML : "";
      list.appendChild(p);
      return p;
    });
    document.body.appendChild(ov);
    document.body.classList.add("np-open");

    var seek = ov.querySelector(".np-seek"), pp = ov.querySelector(".np-pp");
    var now = -1, hold = 0, dragging = false;
    function sync() {
      var t = au.currentTime - off, i = -1;
      for (var k = 0; k < lines.length; k++) {
        if (parseFloat(lines[k].getAttribute("data-at")) <= t) i = k; else break;
      }
      if (i !== now) {
        if (now >= 0) lines[now].classList.remove("is-now");
        now = i;
        if (i >= 0) {
          lines[i].classList.add("is-now");
          if (Date.now() > hold) lines[i].scrollIntoView({ block: "center", behavior: "smooth" });
        }
      }
      var d = isFinite(au.duration) ? au.duration : 0;
      seek.max = Math.max(1, Math.floor(d));
      if (!dragging) seek.value = Math.floor(au.currentTime);
      ov.querySelector(".np-t").textContent = clock(au.currentTime);
      ov.querySelector(".np-d").textContent = clock(d);
      pp.textContent = au.paused ? "Play" : "Pause";
    }
    ["timeupdate", "play", "pause", "loadedmetadata", "durationchange", "seeked"].forEach(function (n) {
      au.addEventListener(n, sync);
    });
    /* Scrolling by hand should not be fought for a few seconds. */
    ["wheel", "touchstart", "keydown"].forEach(function (n) {
      list.addEventListener(n, function () { hold = Date.now() + 4000; }, { passive: true });
    });
    list.addEventListener("click", function (ev) {
      var p = ev.target.closest && ev.target.closest(".np-line");
      if (!p) return;
      hold = 0;
      au.currentTime = Math.max(0, parseFloat(p.getAttribute("data-at")) + off);
      if (au.paused) au.play();
    });
    pp.addEventListener("click", function () { if (au.paused) au.play(); else au.pause(); });
    ov.querySelector(".np-back").addEventListener("click", function () { au.currentTime = Math.max(0, au.currentTime - 15); });
    ov.querySelector(".np-fwd").addEventListener("click", function () { au.currentTime = au.currentTime + 15; });
    seek.addEventListener("input", function () { dragging = true; ov.querySelector(".np-t").textContent = clock(seek.value); });
    seek.addEventListener("change", function () { au.currentTime = parseFloat(seek.value); dragging = false; });

    function close() {
      ["timeupdate", "play", "pause", "loadedmetadata", "durationchange", "seeked"].forEach(function (n) {
        au.removeEventListener(n, sync);
      });
      document.removeEventListener("keydown", onkey);
      ov.remove();
      document.body.classList.remove("np-open");
      if (opener && opener.focus) opener.focus();
    }
    function onkey(ev) { if (ev.key === "Escape") close(); }
    document.addEventListener("keydown", onkey);
    ov.querySelector(".np-close").addEventListener("click", close);
    ov.querySelector(".np-close").focus();
    sync();
    if (au.paused) au.play();
  }

  function showFollow() {
    var b = document.querySelector(".listen-follow");
    if (b) b.hidden = false;
  }
  document.addEventListener("click", function (ev) {
    if (ev.target.closest && ev.target.closest(".listen-follow")) openFollow();
  });
  showFollow();

  /* The lock screen and headphone buttons, where the browser has them. */
  document.addEventListener("play", function (ev) {
    var au = ev.target, box = document.querySelector(".listen");
    if (!au.classList || !au.classList.contains("listen-audio") || !box || !("mediaSession" in navigator)) return;
    try {
      var art = box.getAttribute("data-art");
      navigator.mediaSession.metadata = new MediaMetadata({
        title: box.getAttribute("data-title") || document.title,
        artist: "Shri Devchand bhai Shah",
        album: box.getAttribute("data-sub") || "Avlokan",
        artwork: art ? [{ src: new URL(art, location.href).href, sizes: "780x1080", type: "image/jpeg" }] : []
      });
      navigator.mediaSession.setActionHandler("seekbackward", function () { au.currentTime = Math.max(0, au.currentTime - 15); });
      navigator.mediaSession.setActionHandler("seekforward", function () { au.currentTime += 15; });
    } catch (err) {}
  }, true);

  function play(autoplay, seconds) {
    var quiet = audioEl();
    if (quiet) quiet.pause();
    var id = holder.getAttribute("data-youtube");
    playingId = id;
    holder.classList.add("is-playing");
    dock.hidden = false;
    dock.innerHTML = "";
    /* The whole path, not the file name. Once you have navigated away the
       link is being resolved against a different directory, and a bare
       "2000-11-06-….html" points at nothing. */
    dock.appendChild(dockChrome(document.title, location.pathname));
    var shell = document.createElement("div");
    shell.className = "dock-frame";
    dock.appendChild(shell);
    floating = false;
    place();

    if (apiReady && window.YT && YT.Player) {
      var mount = document.createElement("div");
      mount.id = "player-mount";      /* YT.Player needs an element with an id */
      shell.appendChild(mount);
      player = new YT.Player(mount, {
        videoId: id,
        playerVars: { rel: 0, playsinline: 1, autoplay: autoplay ? 1 : 0,
                      start: seconds ? Math.floor(seconds) : 0 },
        events: { onReady: watch, onStateChange: watch, onError: refused }
      });
      return null;
    }
    var frame = document.createElement("iframe");
    frame.src = embedUrl(id) + (autoplay ? "&autoplay=1" : "") +
                (seconds ? "&start=" + Math.floor(seconds) : "");
    frame.title = "Recording";
    frame.allow = "accelerometer; autoplay; encrypted-media; picture-in-picture";
    frame.allowFullscreen = true;
    shell.appendChild(frame);
    if (autoplay) watchByClock(seconds || 0);
    return frame;
  }

  /* Some recordings will not play outside YouTube however they are embedded —
     a bare iframe with no parameters at all is refused just the same. Nothing
     in the video's public metadata says so, so it can only be discovered by
     the player failing. Rather than leave YouTube's black "This video is
     unavailable" box sitting in the page, say what happened and send the
     reader where it does play.

     101 and 150 both mean the owner or a rights holder has disallowed
     embedding; 2 and 5 are a bad id and a playback failure. */
  function refused(event) {
    var code = event && event.data;
    if (code !== 101 && code !== 150 && code !== 2 && code !== 5) return;
    var id = holder.getAttribute("data-youtube");
    stop();
    holder.classList.add("elsewhere");
    holder.innerHTML =
      '<p>This recording plays on YouTube but cannot be shown here. ' +
      'That is a restriction on the video itself, not on this page.</p>' +
      '<p><a href="https://www.youtube.com/watch?v=' + id + '">Watch it on YouTube</a></p>';
  }

  if (holder) {
    var start = document.createElement("button");
    start.type = "button";
    start.className = "play";
    start.setAttribute("aria-label", "Play the recording");
    start.innerHTML = '<span class="play-mark" aria-hidden="true"></span>';
    start.addEventListener("click", function () { play(true); });
    holder.appendChild(start);

    /* Loaded here, above the transcript-only code below, because most pages
       have no transcript and returned early — so the API never arrived and a
       refused recording could never be noticed. */
    var tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(tag);
    window.onYouTubeIframeAPIReady = function () { apiReady = true; };
  }

  /* ---- carrying it to the next sitting --------------------------------------
     A link is followed by fetching the next page and swapping what is inside
     <main>. The dock is outside <main>, so the recording is never touched and
     keeps playing while you read ahead. Anything that goes wrong here falls
     through to an ordinary page load, which is what the browser would have
     done anyway. */
  function samePage(href) {
    try {
      var url = new URL(href, location.href);
      if (url.origin !== location.origin || !/\.html$/.test(url.pathname)) return false;
      /* A link to somewhere on the page you are already on is the browser's
         own job. Taking it over replaces <main> and scrolls to the top, which
         is the opposite of what was clicked: it broke every entry in the
         book's index the moment that page began loading this script. */
      if (url.hash && url.pathname === location.pathname) return false;
      return true;
    } catch (err) { return false; }
  }

  function swap(url, push) {
    return fetch(url, { credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.text() : Promise.reject(r.status); })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, "text/html");
        var fresh = doc.querySelector("main");
        var here = document.querySelector("main");
        if (!fresh || !here) return Promise.reject("no main");
        here.replaceWith(fresh);
        /* The masthead sits outside <main> and its links are relative to the
           page they were written for. Leaving it alone meant that after
           moving to a sitting the "The book" link still read
           `book/index.html`, which from inside /d/ resolves to
           /d/book/index.html and is nothing at all. Every link up there was
           wrong by one directory for as long as you stayed on the site. */
        var head = doc.querySelector("header.masthead");
        var oldHead = document.querySelector("header.masthead");
        if (head && oldHead) oldHead.replaceWith(head);
        document.title = doc.title;
        if (push) history.pushState({}, "", url);
        atPath = location.pathname;
        window.scrollTo(0, 0);
        bind();
        /* The recording carries over. On any other page it floats; come back
           to the page it belongs to and it settles into place again. */
        if (playingId) {
          var home = document.querySelector('.video[data-youtube="' + playingId + '"]');
          floating = !home;
          if (home) home.classList.add("is-playing");
          place();
        }
        return true;
      });
  }

  document.addEventListener("click", function (ev) {
    if (ev.defaultPrevented || ev.button || ev.metaKey || ev.ctrlKey ||
        ev.shiftKey || ev.altKey) return;
    var a = ev.target.closest && ev.target.closest("a[href]");
    if (!a || a.target || a.hasAttribute("download") || !samePage(a.href)) return;
    ev.preventDefault();
    swap(a.href, true).catch(function () { location.href = a.href; });
  });

  /* Which page we are on, as distinct from where we are in it. */
  var atPath = location.pathname;

  window.addEventListener("popstate", function () {
    /* Going to a fragment is a history entry too, and some browsers deliver
       it here as a popstate rather than only as a hashchange. Rebuilding the
       page for it replaces <main> and scrolls to the top — which is how every
       link in the book's index came to do nothing at all: you arrived at the
       aphorism and were pulled straight back up. Only a change of page is a
       change of page; moving within one is the browser's own business. */
    if (location.pathname === atPath) return;
    atPath = location.pathname;
    swap(location.href, false).catch(function () { location.reload(); });
  });

  /* Everything below depends on the page currently in <main>, so it is run
     again after a swap. */
  function bind() {
    page = location.pathname;
    blocks = [].slice.call(document.querySelectorAll(".block[data-start]"));
    holder = document.querySelector(".video[data-youtube]");
    if (holder && !holder.querySelector("button.play")) addPlayButton();
    showFollow();
    bindTranscript();
    place();
    resumeFromHash();
    /* Following a link swaps what is in <main> and leaves the script running,
       so anything that decorated the old content has to be run again over the
       new. The heard ticks were applied once, at load, and so disappeared the
       moment you moved through a series the way anyone would — by clicking
       Part 2 from Part 1. Fourth time this has caught something: the
       masthead's links, resume-from-hash and the heard toggle were the
       others. Anything that decorates or adds to the page belongs here. */
    addHeardToggle();
    mark();
  }

  function addPlayButton() {
    var start = document.createElement("button");
    start.type = "button";
    start.className = "play";
    start.setAttribute("aria-label", "Play the recording");
    start.innerHTML = '<span class="play-mark" aria-hidden="true"></span>';
    start.addEventListener("click", function () { play(true); });
    holder.appendChild(start);
  }

  function bindTranscript() {
    if (!blocks.length) return;
    wireTimestamps();
    KEY = "avlokan:pos:" + page;
    MARKS = "avlokan:marks:" + page;
    live = null;
    toolbar();
    restoreMarks();
  }

  var KEY = "avlokan:pos:" + page;
  var MARKS = "avlokan:marks:" + page;

  /* ---- the book's index ---------------------------------------------------
     The index is already complete in the page and every link already works.
     All this adds is telling you where you are in it — which of a hundred and
     fourteen aphorisms is on the screen — and keeping that entry in view in a
     column that is itself scrollable. */
  (function () {
    var index = document.querySelector(".book-index");
    var marks = index && [].slice.call(document.querySelectorAll(".aphorism[id]"));
    if (!index || !marks || marks.length < 2 || !window.IntersectionObserver) return;

    var links = {};
    [].forEach.call(index.querySelectorAll('a[href^="#a"]'), function (a) {
      links[a.getAttribute("href").slice(1)] = a;
    });
    if (!Object.keys(links).length) return;

    var shown = {}, current = null;
    function settle() {
      var first = null;
      marks.forEach(function (m) {
        if (shown[m.id] && (!first || m.offsetTop < first.offsetTop)) first = m;
      });
      var want = first ? links[first.id] : null;
      if (want === current) return;
      if (current) current.removeAttribute("aria-current");
      current = want;
      if (!current) return;
      current.setAttribute("aria-current", "true");
      keepInView(current);
    }

    /* Scroll the index, and only the index. `scrollIntoView` walks up the
       ancestors until the element is visible, and below the sidebar
       breakpoint the index is a strip stuck to the top of the document — so
       bringing an entry into view there meant scrolling the *page* to the
       top. Every link in the book's index appeared to do nothing: you landed
       on the aphorism and were pulled straight back up. */
    function keepInView(link) {
      var box = index.getBoundingClientRect(), at = link.getBoundingClientRect();
      if (index.scrollHeight > index.clientHeight) {
        if (at.top < box.top) index.scrollTop -= box.top - at.top;
        else if (at.bottom > box.bottom) index.scrollTop += at.bottom - box.bottom;
      }
      if (index.scrollWidth > index.clientWidth) {
        if (at.left < box.left) index.scrollLeft -= box.left - at.left;
        else if (at.right > box.right) index.scrollLeft += at.right - box.right;
      }
    }

    var watcher = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { shown[entry.target.id] = entry.isIntersecting; });
      settle();
    }, { rootMargin: "-20% 0px -70% 0px" });
    marks.forEach(function (m) { watcher.observe(m); });
  })();

  /* ---- heard and not heard ------------------------------------------------
     A text can run to three hundred and fifty sittings. Working through one
     over weeks, the only question that matters on its page is which ones are
     already behind you, and until now the only thing answering it was memory.

     A sitting counts as heard when the recording reaches nine tenths of its
     length — the last minutes are the closing stuti, and waiting for the very
     end would mean almost nothing ever counted. It can also be set by hand,
     for the ones listened to on YouTube or on a tape thirty years ago. */
  var PLAYED = "avlokan:played";
  var NEARLY_ALL = 0.9;

  function heard() {
    try { return JSON.parse(localStorage.getItem(PLAYED) || "{}") || {}; }
    catch (err) { return {}; }
  }

  function setHeard(slug, yes) {
    var all = heard();
    if (yes) all[slug] = 1; else delete all[slug];
    try { localStorage.setItem(PLAYED, JSON.stringify(all)); } catch (err) {}
    mark();
  }

  /* The listings are plain HTML built long before anyone played anything, so
     the marks are put on here, from the address each row already links to. */
  function mark() {
    var all = heard();
    [].forEach.call(document.querySelectorAll('a[href$=".html"]'), function (a) {
      /* The resolved path, not the attribute as written. One sitting is
         linked as ../d/x.html from a text page, as d/x.html from the front
         page, and as plain x.html from a sitting standing beside it in its
         own series — and that last form is the series list, which matched
         neither pattern and so was never marked at all. */
      var path = a.pathname || "";
      if (path.indexOf("/d/") === -1) return;
      var hit = /([^/]+)\.html$/.exec(path);
      if (!hit) return;
      var row = a.closest("tr") || a.closest("li") || a;
      row.classList.toggle("is-heard", !!all[hit[1]]);
    });
    /* The sitting you are reading appears in its own series list as plain
       text rather than a link, so nothing above reaches it. */
    var mine = document.querySelector("article.discourse[data-slug]");
    if (mine) {
      [].forEach.call(document.querySelectorAll(".run li > strong"), function (el) {
        var li = el.parentNode;
        if (li) li.classList.toggle("is-heard", !!all[mine.dataset.slug]);
      });
    }
    var here = document.querySelector("article.discourse[data-slug]");
    var toggle = document.querySelector(".heard-toggle");
    if (here && toggle) {
      var on = !!all[here.dataset.slug];
      toggle.setAttribute("aria-pressed", on ? "true" : "false");
      toggle.textContent = on ? "Heard" : "Mark as heard";
    }
  }

  function watchProgress(seconds) {
    var here = document.querySelector("article.discourse[data-slug]");
    if (!here) return;
    var mins = parseInt(here.dataset.minutes || "0", 10);
    if (mins > 0 && seconds > mins * 60 * NEARLY_ALL && !heard()[here.dataset.slug]) {
      setHeard(here.dataset.slug, true);
    }
  }

  /* Built in `bind`, not once at load. Following a link replaces everything
     inside <main> with markup that has never had a button added to it, so a
     control created at load exists only on the first page you open — this one
     vanished on every sitting reached by clicking, which is most of them. The
     play button has always been made this way; so is this now. */
  function addHeardToggle() {
    var here = document.querySelector("article.discourse[data-slug]");
    if (!here || here.querySelector(".heard-toggle")) return;
    var bar = here.querySelector(".links");
    var button = document.createElement("button");
    button.type = "button";
    button.className = "heard-toggle";
    button.addEventListener("click", function () {
      setHeard(here.dataset.slug, !heard()[here.dataset.slug]);
    });
    (bar || here).appendChild(button);
  }

  addHeardToggle();
  mark();

  /* ---- where you left off -------------------------------------------------
     The position of a recording was already being kept, under the page's own
     address, so that "Resume at 12:34" could appear on the sitting itself.
     What it could not do was tell you, from the front page, which sittings
     those were — an address is not a title.

     So alongside it a short list is kept: the last few sittings played, each
     with what it is, when it was given and where you stopped. Entirely in
     this browser. There is no account, nothing is sent anywhere, and clearing
     the browser clears it. The archive cannot see it and neither can I. */
  var RECENT = "avlokan:recent";
  var KEEP = 8;

  function recent() {
    try {
      var got = JSON.parse(localStorage.getItem(RECENT) || "[]");
      return Object.prototype.toString.call(got) === "[object Array]" ? got : [];
    } catch (err) { return []; }
  }

  /* A play mark, ringed by how much of the recording is behind you. The ring
     is the informative half: eight rows of identical triangles would say only
     that these are recordings, which the page already says. An entry from
     before lengths were remembered has no fraction to draw, so it gets the
     mark alone rather than a ring pretending to be at zero. */
  var RING = 2 * Math.PI * 9;

  function resumeMark(x) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "resume-mark");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    function circle(cls, dash) {
      var c = document.createElementNS(svg.namespaceURI, "circle");
      c.setAttribute("cx", "12"); c.setAttribute("cy", "12"); c.setAttribute("r", "9");
      c.setAttribute("class", cls);
      if (dash) { c.setAttribute("stroke-dasharray", RING);
                  c.setAttribute("stroke-dashoffset", dash); }
      return c;
    }
    var whole = x.mins > 0 ? Math.min(x.t / (x.mins * 60), 1) : 0;
    svg.appendChild(circle("ring"));
    if (whole > 0) svg.appendChild(circle("ring-done", RING * (1 - whole)));
    var play = document.createElementNS(svg.namespaceURI, "path");
    play.setAttribute("class", "play-mark");
    play.setAttribute("d", "M10 8.5l5.5 3.5-5.5 3.5z");
    svg.appendChild(play);
    return svg;
  }

  function clock(seconds) {
    var s = Math.max(0, Math.floor(seconds));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    var mm = (h && m < 10 ? "0" : "") + m;
    return (h ? h + ":" : "") + mm + ":" + (r < 10 ? "0" : "") + r;
  }

  /* Under half a minute is not a sitting you were listening to, it is one you
     opened and thought better of. Offering to resume those would bury the
     ones you meant. */
  var WORTH_KEEPING = 30;

  function remember(seconds) {
    var art = document.querySelector("article.discourse[data-slug]");
    if (!art || !(seconds > WORTH_KEEPING)) return;
    var kept = recent().filter(function (x) { return x && x.slug !== art.dataset.slug; });
    kept.unshift({ slug: art.dataset.slug, text: art.dataset.text,
                   when: art.dataset.when, ref: art.dataset.ref,
                   mins: parseInt(art.dataset.minutes || "0", 10) || 0,
                   t: Math.floor(seconds), at: Date.now() });
    try { localStorage.setItem(RECENT, JSON.stringify(kept.slice(0, KEEP))); } catch (err) {}
  }

  /* Someone who has been using the archive already has positions saved but no
     list, because the list did not exist when they listened. The page knows
     what it is, so the first visit back to a sitting puts it in. */
  (function () {
    var art = document.querySelector("article.discourse[data-slug]");
    if (!art) return;
    var was = 0;
    try { was = parseInt(localStorage.getItem("avlokan:pos:" + location.pathname) || "0", 10) || 0; }
    catch (err) { return; }
    var listed = recent().some(function (x) { return x && x.slug === art.dataset.slug; });
    if (was > WORTH_KEEPING && !listed) remember(was);
  })();

  /* Arriving from the front page: start the recording where it was left.
     Deliberately not the `#t…` that a search result uses — that one lands on
     a line to read, and should not begin playing under you.

     Called again after every in-page navigation. Following a link does not
     reload the document, it swaps what is in <main>, so anything that only
     runs when the script first loads never runs again. */
  /* A chapter plays its moment here rather than following its link to
     YouTube. One listener on the document, so it needs nothing from bind():
     the chapters are found at the moment of the click, on whatever page is
     in <main> by then. */
  document.addEventListener("click", function (ev) {
    if (ev.defaultPrevented || ev.button || ev.metaKey || ev.ctrlKey ||
        ev.shiftKey || ev.altKey) return;
    var a = ev.target.closest && ev.target.closest("ol.chapters a[data-at]");
    if (!a) return;
    var at = parseInt(a.getAttribute("data-at"), 10) || 0;
    /* While the audio is playing a chapter moves the audio. Its file may be
       a version whose clock is shifted from the chapters'; data-offset says by
       how much, and is absent when that is not known. */
    var au = audioEl();
    if (au && !au.paused && au.hasAttribute("data-offset")) {
      ev.preventDefault();
      au.currentTime = Math.max(0, at + (parseFloat(au.getAttribute("data-offset")) || 0));
      return;
    }
    if (!holder) return;
    ev.preventDefault();
    if (playingId === holder.getAttribute("data-youtube") && player && player.seekTo) {
      player.seekTo(at, true);
      player.playVideo();
    } else {
      play(true, at);
    }
    var box = holder.getBoundingClientRect();
    if (box.bottom < 0 || box.top > window.innerHeight) {
      holder.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  });

  function resumeFromHash() {
    var at = /^#at([0-9]+)$/.exec(location.hash || "");
    if (!at || !holder) return;
    if (playingId === holder.getAttribute("data-youtube")) return;
    play(true, parseInt(at[1], 10));
  }
  resumeFromHash();

  /* Positions saved before this list existed, or on a visit too short to be
     recorded in it. The page has the address but not the name, so it asks:
     the lookup is fetched only when there is something in it to look up. */
  function resolveOrphans() {
    var known = {}, orphans = [];
    recent().forEach(function (x) { if (x && x.slug) known[x.slug] = 1; });
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (!key || key.indexOf("avlokan:pos:") !== 0) continue;
      var hit = /([^/]+)\.html$/.exec(key);
      if (!hit || known[hit[1]]) continue;
      var at = parseInt(localStorage.getItem(key) || "0", 10) || 0;
      if (at > WORTH_KEEPING) orphans.push({ slug: hit[1], t: at });
    }
    if (!orphans.length) return Promise.resolve([]);
    return fetch("assets/sittings.json").then(function (r) { return r.json(); })
      .then(function (all) {
        return orphans.map(function (o) {
          var row = all[o.slug];
          return row ? { slug: o.slug, text: row[0], when: row[1], ref: row[2],
                         t: o.t, at: 0 } : null;
        }).filter(Boolean);
      }).catch(function () { return []; });
  }

  (function () {
    var panel = document.getElementById("recent");
    if (!panel) return;
    resolveOrphans().then(function (found) {
      if (found.length) {
        var merged = recent().concat(found);
        merged.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
        try { localStorage.setItem(RECENT, JSON.stringify(merged.slice(0, KEEP))); }
        catch (err) {}
      }
      show();
    });

    function show() {
    var items = recent().filter(function (x) { return x && x.slug && x.t; });
    if (!items.length) return;
    var list = panel.querySelector("ol");
    items.forEach(function (x) {
      var li = document.createElement("li");
      var a = document.createElement("a");
      a.href = "d/" + x.slug + ".html#at" + x.t;
      a.appendChild(resumeMark(x));
      a.appendChild(document.createElement("strong")).textContent = x.text || x.slug;
      var sub = document.createElement("span");
      sub.className = "muted";
      sub.textContent = [x.when, x.ref].filter(Boolean).join(" · ");
      a.appendChild(sub);
      var at = document.createElement("span");
      at.className = "at";
      at.textContent = "stopped at " + clock(x.t);
      a.appendChild(at);
      li.appendChild(a);
      list.appendChild(li);
    });
    panel.hidden = false;
    panel.querySelector(".forget").addEventListener("click", function () {
      try { localStorage.removeItem(RECENT); } catch (err) {}
      panel.hidden = true;
    });
    }
  })();

  /* ---- the book, for review ------------------------------------------------
     Only ever on review.html, and only ever useful while ./edit.sh is
     answering. Each aphorism saves on its own: a hundred and fourteen of them
     behind one Save at the bottom is a page you cannot leave half-done. */
  [].forEach.call(document.querySelectorAll(".review[data-n]"), function (block) {
    var area = block.querySelector("textarea");
    var said = block.querySelector(".said");
    var was = area.value;
    block.querySelector(".save").addEventListener("click", function () {
      if (area.value.trim() === was.trim()) { said.textContent = "Unchanged."; return; }
      said.textContent = "Saving…";
      fetch("/aphorism", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ n: parseInt(block.dataset.n, 10), english: area.value })
      }).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      }).then(function (answer) {
        was = area.value;
        said.textContent = answer.message || "Saved.";
        block.dataset.state = "yours";
        block.querySelector(".state").textContent = "yours";
        var tally = document.getElementById("tally");
        if (tally && answer.tally) tally.textContent = answer.tally;
      }).catch(function () {
        said.textContent = "Not saved — is ./edit.sh running?";
      });
    });
  });

  /* ---- corrections -------------------------------------------------------
     The form is on every discourse page and hidden on all of them. Shift+E
     opens it; so does `?edit` on the address, which is the only way in from a
     phone or a television.

     Saving tries the local editor first. `./edit.sh` answers POST /correction
     and writes the file; anywhere else that request fails and the same JSON
     goes to the clipboard instead, to be pasted wherever it can be acted on.
     Either way nothing is lost between noticing and recording. */
  var fix = document.querySelector("form.fix");
  if (fix) {
    var said = fix.querySelector(".said");

    function show() {
      fix.hidden = false;
      fix.scrollIntoView({ block: "center" });
      var first = fix.querySelector("input, textarea");
      if (first) first.focus();
    }

    /* `\b` doubled on purpose: these scripts live inside ordinary Python
       strings, where a single backslash-b is a backspace character. It
       compiled to /[?&]edit<BS>/, which matches nothing. */
    if (/[?&]edit\b/.test(location.search)) show();

    document.addEventListener("keydown", function (ev) {
      var on = ev.target && ev.target.tagName || "";
      if (/INPUT|TEXTAREA|SELECT/.test(on)) return;
      if (ev.shiftKey && (ev.key === "E" || ev.key === "e")) { ev.preventDefault(); show(); }
    });

    fix.querySelector(".cancel").addEventListener("click", function () {
      fix.hidden = true;
    });

    function tell(message) { said.textContent = message; }

    fix.addEventListener("submit", function (ev) {
      ev.preventDefault();
      /* Only what actually differs. A correction that restates the current
         value is noise in the history and, worse, reads later as a decision
         somebody made on purpose. */
      var body = { key: fix.dataset.key, was: fix.dataset.slug,
                   date: fix.dataset.date };
      var any = false;
      ["scripture", "reference", "part_no"].forEach(function (name) {
        var field = fix.elements[name];
        if (!field) return;
        var now = field.value.trim();
        if (now === field.defaultValue.trim()) return;
        body[name] = (name === "part_no")
          ? (now === "" ? null : parseInt(now, 10)) : now;
        any = true;
      });
      body.why = fix.elements.why.value.trim();
      if (!any) { tell("Nothing is different from what the page already says."); return; }
      if (!body.why) { tell("Say why, so a later reader can disagree with it."); return; }

      tell("Saving…");
      fetch("/correction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      }).then(function (r) {
        if (!r.ok) throw new Error("editor said " + r.status);
        return r.json();
      }).then(function (answer) {
        tell(answer.message || "Saved. Rebuilding…");
        if (answer.reload) setTimeout(function () { location.reload(); }, 900);
      }).catch(function () {
        var text = JSON.stringify(body, null, 1);
        var copy = navigator.clipboard && navigator.clipboard.writeText(text);
        if (copy) {
          copy.then(function () {
            tell("The editor is not running, so this is on your clipboard instead.");
          }).catch(function () { tell(text); });
        } else {
          tell(text);
        }
      });
    });
  }

  if (!blocks.length) { bind(); return; }

  /* ---- 2. click a timestamp to jump there ---- */
  function seek(seconds) {
    if (player && player.seekTo) { player.seekTo(seconds, true); player.playVideo(); }
    else if (holder) {
      var i = holder.querySelector("iframe");
      if (i) i.src = i.src.replace(/([?&])start=\d+/, "$1") + "&start=" + Math.floor(seconds) + "&autoplay=1";
    }
  }
  function wireTimestamps() {
    blocks.forEach(function (b) {
      var t = b.querySelector(".t");
      if (!t || t.dataset.wired) return;
      t.dataset.wired = "1";
      t.setAttribute("role", "button");
      t.setAttribute("tabindex", "0");
      t.addEventListener("click", function () { seek(parseFloat(b.dataset.start)); });
      t.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); t.click(); }
      });
    });
  }
  wireTimestamps();

  /* ---- 3. follow along, and remember where you stopped ---- */
  var follow = true, live = null;

  function highlight(seconds) {
    var found = null;
    for (var i = 0; i < blocks.length; i++) {
      if (seconds >= parseFloat(blocks[i].dataset.start)) found = blocks[i]; else break;
    }
    if (found === live) return;
    if (live) live.classList.remove("is-live");
    live = found;
    if (live) {
      live.classList.add("is-live");
      if (follow) live.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }

  function noteTime(t, ticks) {
    highlight(t);
    try { localStorage.setItem(KEY, String(Math.floor(t))); } catch (err) {}
    /* The front-page list is rewritten whole each time, so it is kept to
       once every few seconds rather than every tick. */
    if (ticks % 5 === 0) { remember(t); watchProgress(t); }
  }

  function watch() {
    clearInterval(timer);
    var ticks = 0;
    timer = setInterval(function () {
      if (!player || !player.getCurrentTime) return;
      noteTime(player.getCurrentTime(), ++ticks);
    }, 1000);
  }

  /* ---- keeping time without the API ------------------------------------------
     Everything above depends on YouTube's iframe API, which is a script from
     youtube.com and is therefore one of the first things an ad blocker stops.
     When it does not arrive, `play` falls back to a plain iframe — the
     recording plays perfectly and there is no handle on it, so nothing was
     recorded at all: no position, no resume, no marking a sitting heard. The
     archive looked, to anyone running a blocker, as though the feature simply
     did not exist. It is also what a reader on a strict network gets.

     So when there is no player to ask, the clock is used instead. It cannot
     see a pause taken inside the iframe, so it can run ahead of the recording;
     it is capped at the sitting's own length, and a resume that lands a little
     early is a far smaller failure than no resume at all. */
  function watchByClock(from) {
    clearInterval(timer);
    var began = Date.now(), ticks = 0;
    var here = document.querySelector("article.discourse[data-minutes]");
    var limit = here ? parseInt(here.dataset.minutes || "0", 10) * 60 : 0;
    timer = setInterval(function () {
      var t = (from || 0) + (Date.now() - began) / 1000;
      if (limit && t > limit) { clearInterval(timer); return; }
      noteTime(t, ++ticks);
    }, 1000);
  }

  function toolbar() {
    var was = document.querySelector(".transcript .toolbar");
    if (was) was.remove();
    var bar = document.createElement("div");
    bar.className = "toolbar";
    var saved = 0;
    try { saved = parseInt(localStorage.getItem(KEY) || "0", 10) || 0; } catch (err) {}

    if (saved > 30) {
      var resume = document.createElement("button");
      var m = Math.floor(saved / 60), s = saved % 60;
      resume.textContent = "Resume at " + m + ":" + (s < 10 ? "0" : "") + s;
      resume.addEventListener("click", function () { seek(saved); });
      bar.appendChild(resume);
    }

    var f = document.createElement("button");
    f.textContent = "Follow along";
    f.setAttribute("aria-pressed", "true");
    f.addEventListener("click", function () {
      follow = !follow;
      f.setAttribute("aria-pressed", follow ? "true" : "false");
    });
    bar.appendChild(f);

    var copy = document.createElement("button");
    copy.textContent = "Copy my highlights";
    copy.addEventListener("click", function () {
      var picked = blocks.filter(function (b) { return b.classList.contains("is-marked"); });
      if (!picked.length) { copy.textContent = "Nothing highlighted yet"; setTimeout(function(){ copy.textContent = "Copy my highlights"; }, 1800); return; }
      var out = picked.map(function (b) {
        return "[" + b.querySelector(".t").textContent + "] " + b.querySelector(".w").innerText;
      }).join("\n\n") + "\n\n" + location.href;
      var ta = document.createElement("textarea");
      ta.value = out; ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch (err) {}
      ta.remove();
      copy.textContent = "Copied " + picked.length + " passages";
      setTimeout(function () { copy.textContent = "Copy my highlights"; }, 2200);
    });
    bar.appendChild(copy);

    var section = document.getElementById("transcript");
    if (section) section.insertBefore(bar, section.querySelector(".blocks"));
  }

  /* ---- 4. highlight a passage by clicking its text ---- */
  function restoreMarks() {
    var marked = {};
    try { marked = JSON.parse(localStorage.getItem(MARKS) || "{}"); } catch (err) {}
    blocks.forEach(function (b) {
      if (marked[b.dataset.start]) b.classList.add("is-marked");
      var w = b.querySelector(".w");
      if (!w || w.dataset.wired) return;
      w.dataset.wired = "1";
      w.addEventListener("dblclick", function () {
        b.classList.toggle("is-marked");
        if (b.classList.contains("is-marked")) marked[b.dataset.start] = 1;
        else delete marked[b.dataset.start];
        try { localStorage.setItem(MARKS, JSON.stringify(marked)); } catch (err) {}
      });
    });
  }

  bindTranscript();

  /* The player itself is built when play is pressed; see section 1. */
})();
