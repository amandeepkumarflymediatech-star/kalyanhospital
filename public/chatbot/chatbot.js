(function () {
  'use strict';

  var scripts = document.querySelectorAll('script[src]');
  var selfSrc = '';
  for (var i = 0; i < scripts.length; i++) {
    if (scripts[i].src.indexOf('chatbot.js') !== -1) { selfSrc = scripts[i].src; break; }
  }
  var baseUrl    = selfSrc ? selfSrc.substring(0, selfSrc.lastIndexOf('/') + 1) : '/chatbot/';
  if (!baseUrl || baseUrl === '/') { baseUrl = '/chatbot/'; }
  var handlerUrl = baseUrl + 'chat-handler.php';

  var link = document.createElement('link');
  link.rel  = 'stylesheet';
  link.href = baseUrl + 'chatbot.css';
  document.head.appendChild(link);

  // State
  var allQuestions     = [];   // full list from server
  var questions        = [];   // active list after condition filter
  var settings         = {};
  var answers          = {};
  var currentIndex     = 0;
  var selectedCondition = null;
  var selectedCategory  = null;
  var submitted         = false;
  var multiSelected    = [];
  var chatHistory      = [];   // back-navigation snapshots
  var goingBack        = false; // flag to skip push during back navigation
  var inactivityTimer  = null;
  var INACTIVITY_MS    = 5 * 60 * 1000;

  var launcher, bubble, cbBtn, cbWindow, messagesEl, inputArea;
  var PRIMARY  = '#E63946';
  var POSITION = 'bottom-right';

  function init() {
    launcher = document.createElement('div');
    launcher.id = 'cb-launcher';

    bubble = document.createElement('div');
    bubble.id = 'cb-bubble';
    bubble.innerHTML = 'Hi! How can we help you?<button id="cb-bubble-close" aria-label="Close">&times;</button>';
    bubble.style.display = 'none';

    cbBtn = document.createElement('button');
    cbBtn.id = 'cb-btn';
    cbBtn.setAttribute('aria-label', 'Open chat');
    cbBtn.innerHTML = iconSvg('chat');

    launcher.appendChild(bubble);
    launcher.appendChild(cbBtn);
    document.body.appendChild(launcher);

    function checkMobileDisplay() {
      if (window.innerWidth <= 768) {
        launcher.style.setProperty('display', 'none', 'important');
      } else {
        launcher.style.removeProperty('display');
      }
    }
    checkMobileDisplay();
    window.addEventListener('resize', checkMobileDisplay);

    cbWindow = document.createElement('div');
    cbWindow.id = 'cb-window';
    cbWindow.setAttribute('data-lenis-prevent', '');
    cbWindow.classList.add('cb-hidden');
    cbWindow.innerHTML =
      '<div id="cb-header">' +
        '<div id="cb-header-left"><div id="cb-header-avatar"></div><div id="cb-header-info"><span id="cb-header-text">Chat with Us</span><span class="cb-online"><span class="cb-dot"></span>Online</span></div></div>' +
        '<div id="cb-header-right">' +
          '<button id="cb-refresh" aria-label="Restart chat"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:middle"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>' +
          '<button id="cb-close" aria-label="Close">' + iconSvgRaw('close-white') + '</button>' +
        '</div>' +
      '</div>' +
      '<div id="cb-messages" data-lenis-prevent></div>' +
      '<div id="cb-input-area"></div>';
    document.body.appendChild(cbWindow);

    messagesEl = cbWindow.querySelector('#cb-messages');
    inputArea  = cbWindow.querySelector('#cb-input-area');

    // Keep wheel and touch scroll strictly inside the messages container (prevents Lenis/body hijacking)
    messagesEl.addEventListener('wheel', function (e) {
      e.stopPropagation();
    }, { passive: true });
    messagesEl.addEventListener('touchmove', function (e) {
      e.stopPropagation();
    }, { passive: true });

    cbBtn.addEventListener('click', toggleWindow);
    cbWindow.querySelector('#cb-close').addEventListener('click', closeWindow);
    cbWindow.querySelector('#cb-refresh').addEventListener('click', restartChat);
    bubble.querySelector('#cb-bubble-close').addEventListener('click', function (e) {
      e.stopPropagation();
      bubble.style.display = 'none';
    });
    bubble.addEventListener('click', function () {
      bubble.style.display = 'none';
      openWindow();
    });

    setTimeout(function () {
      if (cbWindow.classList.contains('cb-hidden')) bubble.style.display = 'block';
    }, 2000);

    fetchQuestions();
  }

  // ── Premium SVG icons ──
  function iconSvgRaw(type) {
    if (type === 'chat')        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
    if (type === 'close-white') return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" style="display:inline-block;vertical-align:middle"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
    if (type === 'phone')       return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.61 3.44 2 2 0 0 1 3.6 1.27h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 8.63a16 16 0 0 0 6 6l.87-.87a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 21.73 16z"/></svg>';
    if (type === 'heart')       return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#fff" stroke="none"><path d="M12 21.593c-5.63-5.539-11-10.297-11-14.402 0-3.791 3.068-5.191 5.281-5.191 1.312 0 4.151.501 5.719 4.457 1.59-3.968 4.464-4.447 5.726-4.447 2.54 0 5.274 1.621 5.274 5.181 0 4.069-5.136 8.625-11 14.402z"/></svg>';
    return iconSvgRaw('chat');
  }

  function iconSvg(type) {
    return iconSvgRaw(type);
  }

  // Condition icons — clean medical SVGs
  function conditionIcon(icon) {
    var icons = {
      knee:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="12" rx="5" ry="7"/><path d="M7 12c0-2.8 2.2-5 5-5"/><path d="M12 19c2.8 0 5-2.2 5-5"/><circle cx="12" cy="12" r="2"/></svg>',
      back:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M8 6l4-4 4 4M8 18l4 4 4-4"/><path d="M8 10h8M8 14h8"/></svg>',
      back_neck:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M8 6l4-4 4 4M8 18l4 4 4-4"/><path d="M8 10h8M8 14h8"/></svg>',
      hip:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4c0 4 3 6 6 6s6-2 6-6"/><path d="M6 4C4 8 4 14 6 18l2 3M18 4c2 4 2 10 0 14l-2 3"/><path d="M8 21h8"/></svg>',
      sports:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3c0 0-2 4-2 9s2 9 2 9"/><path d="M3 12h18"/><path d="M4.2 7.5c2 1 3.8 1.5 7.8 1.5s5.8-.5 7.8-1.5"/><path d="M4.2 16.5c2-1 3.8-1.5 7.8-1.5s5.8.5 7.8 1.5"/></svg>',
      shoulder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8c2-4 8-6 12-4"/><path d="M16 4c3 2 5 6 4 10"/><path d="M20 14c-1 3-4 6-8 7"/><path d="M12 21c-4-1-7-4-8-8"/><circle cx="12" cy="10" r="3"/></svg>',
      joint:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><path d="M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/></svg>',
    };
    return icons[icon] || icons['joint'];
  }

  // Category icons — 9 service options
  function categoryIcon(icon) {
    var icons = {
      joint_bone:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 6.5a4 4 0 1 0 5.66 5.66M17.5 17.5a4 4 0 1 0-5.66-5.66"/><line x1="8" y1="8" x2="16" y2="16"/></svg>',
      back_neck:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M8 6l4-4 4 4M8 18l4 4 4-4"/><path d="M8 10h8M8 14h8"/></svg>',
      surgery:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12h-4l-3 3-4-6-3 3H2"/><circle cx="18" cy="6" r="2"/><path d="M16.6 7.4L14 10"/></svg>',
      diagnostic:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M9 7h6M9 11h6M9 15h4"/><circle cx="17" cy="17" r="3"/><path d="M19.5 19.5L22 22"/></svg>',
      appointment: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/></svg>',
      emergency:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
      cost:        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
      insurance:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>',
      staff:       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.61 3.44 2 2 0 0 1 3.6 1.27h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 8.63a16 16 0 0 0 6 6l.87-.87a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 21.73 16z"/></svg>',
    };
    return icons[icon] || icons['staff'];
  }

  function applyDesign(s) {
    PRIMARY  = s.chatbot_primary_color || '#E63946';
    POSITION = s.chatbot_position      || 'bottom-right';

    var style = document.getElementById('cb-dynamic-style');
    if (!style) { style = document.createElement('style'); style.id = 'cb-dynamic-style'; document.head.appendChild(style); }
    style.textContent =
      '#cb-btn { background: ' + PRIMARY + ' !important; box-shadow: 0 4px 20px ' + PRIMARY + '55 !important; }' +
      '#cb-btn:hover { background: ' + darken(PRIMARY) + ' !important; }' +
      '#cb-header { background: linear-gradient(135deg,' + PRIMARY + ',' + darken(PRIMARY) + ') !important; }' +
      '.cb-msg.user .cb-bubble { background: ' + PRIMARY + ' !important; }' +
      '.cb-opt-btn:hover, .cb-opt-btn.selected { background: ' + PRIMARY + ' !important; border-color: ' + PRIMARY + ' !important; color: #fff !important; }' +
      '.cb-opt-btn { border-color: ' + PRIMARY + ' !important; color: ' + PRIMARY + ' !important; }' +
      '.cb-cond-btn:hover, .cb-cond-btn.selected { background: ' + PRIMARY + ' !important; border-color: ' + PRIMARY + ' !important; color: #fff !important; }' +
      '.cb-cond-btn:hover svg, .cb-cond-btn.selected svg { stroke: #fff !important; }' +
      '.cb-send-btn { background: ' + PRIMARY + ' !important; }' +
      '.cb-send-btn:hover { background: ' + darken(PRIMARY) + ' !important; }' +
      '.cb-scale-btn.selected, .cb-scale-btn:hover { background: ' + PRIMARY + ' !important; color: #fff !important; border-color: ' + PRIMARY + ' !important; }' +
      '.cb-scale-btn { border-color: ' + PRIMARY + '55 !important; color: ' + PRIMARY + ' !important; }' +
      '.cb-next-btn { background: ' + PRIMARY + ' !important; }' +
      '.cb-next-btn:hover { background: ' + darken(PRIMARY) + ' !important; }' +
      '.cb-input-row input:focus, .cb-input-row textarea:focus { border-color: ' + PRIMARY + ' !important; box-shadow: 0 0 0 3px ' + PRIMARY + '20 !important; }' +
      '#cb-header-avatar { background: ' + darken(PRIMARY) + ' !important; }' +
      /* SVG protection — prevents WordPress/theme CSS from hiding chatbot icons */
      '#cb-launcher svg, #cb-window svg { display:inline-block !important; visibility:visible !important; overflow:visible !important; max-width:none !important; max-height:none !important; }' +
      '#cb-launcher button { line-height:1 !important; }' +
      '#cb-window button { line-height:1 !important; }';

    if (POSITION === 'bottom-left') {
      launcher.style.right = 'auto';
      launcher.style.left  = '24px';
      launcher.style.alignItems = 'flex-start';
      cbWindow.style.right = 'auto';
      cbWindow.style.left  = '24px';
    }

    var titleEl = document.getElementById('cb-header-text');
    if (titleEl) titleEl.textContent = s.chatbot_widget_title || 'Chat with Us';

    var avatarEl = document.getElementById('cb-header-avatar');
    if (avatarEl) {
      var iconType = s.chatbot_icon_type || 'default';
      var iconUrl  = s.chatbot_icon_url  || '';
      if (iconType === 'image' && iconUrl) {
        avatarEl.innerHTML = '<img src="' + iconUrl + '" width="60" height="60" style="width:100%;height:100%;object-fit:cover;border-radius:50%" alt="Kalyan Hospital Support">';
      } else {
        avatarEl.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="20" height="20"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>';
      }
    }

    var iconType = s.chatbot_icon_type || 'default';
    var iconUrl  = s.chatbot_icon_url  || '';
    setLauncherIcon(iconType, iconUrl);
    updateBubbleText();
  }

  function setLauncherIcon(iconType, iconUrl) {
    if (iconType === 'image' && iconUrl) {
      cbBtn.innerHTML = '<img src="' + iconUrl + '" width="60" height="60" style="width:100%;height:100%;object-fit:cover;border-radius:50%;display:block" alt="Kalyan Hospital Support">';
    } else {
      cbBtn.innerHTML = iconSvg('chat');
    }
  }

  function updateBubbleText() {
    var lines = [];
    for (var i = 0; i < allQuestions.length; i++) {
      if (allQuestions[i].field_type === 'info') {
        lines.push(allQuestions[i].question_text.split('\n')[0].trim());
      } else { break; }
    }
    var html = lines.length
      ? lines.map(function(l){ return '<span style="display:block">' + escHtml(l) + '</span>'; }).join('')
      : '<span>Hi! How can we help?</span>';
    bubble.innerHTML = html + '<button id="cb-bubble-close" aria-label="Close">&times;</button>';
    bubble.querySelector('#cb-bubble-close').addEventListener('click', function (e) {
      e.stopPropagation();
      bubble.style.display = 'none';
    });
  }

  function darken(hex) {
    var r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
    r = Math.max(0, r-30); g = Math.max(0, g-30); b = Math.max(0, b-30);
    return '#' + [r,g,b].map(function(v){ return ('0'+v.toString(16)).slice(-2); }).join('');
  }

  function fetchQuestions() {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', handlerUrl + '?action=get_questions', true);
    xhr.onload = function () {
      if (xhr.status === 200) {
        try {
          var data = JSON.parse(xhr.responseText);
          allQuestions = data.questions || [];
          settings     = data;
          // Initial view: only 'all' questions
          questions = allQuestions.filter(function(q){ return q.condition_tag === 'all'; });
          applyDesign(data);
        } catch (e) { /* ignore */ }
      }
    };
    xhr.send();
  }

  // Category → condition_tags mapping
  var CATEGORY_TO_TAGS = {
    joint_bone:  ['joint_bone'],
    back_neck:   ['back_neck'],
    appointment: ['appointment'],
    diagnostic:  ['diagnostic'],
    surgery:     ['surgery'],
    cost:        ['cost'],
  };

  // Called when main category is selected (9 options)
  function applyCategoryFilter(category) {
    selectedCategory = category;
    if (category === 'emergency') { showEmergencyScreen(); return; }
    if (category === 'staff')     { showContactScreen();   return; }
    var validTags = CATEGORY_TO_TAGS[category] || [category];
    var shown = questions.slice(0, currentIndex + 1);
    var remaining = allQuestions.filter(function(q) {
      var t = q.condition_tag;
      return (t === 'all' || validTags.indexOf(t) !== -1) && shown.indexOf(q) === -1;
    });
    questions = shown.concat(remaining);
  }

  // Called when sub-condition is selected (e.g. Knee within Joint/Bone, or Back within Back/Neck)
  function applyConditionFilter(condition) {
    selectedCondition = condition;
    var shown = questions.slice(0, currentIndex + 1);
    var remaining = allQuestions.filter(function(q) {
      var t = q.condition_tag;
      return (t === 'all' || t === condition) && shown.indexOf(q) === -1;
    });
    questions = shown.concat(remaining);
  }

  function showEmergencyScreen() {
    inputArea.innerHTML = '';
    var whatsapp = (settings && settings.whatsapp_number) || '';
    var card = document.createElement('div');
    card.className = 'cb-emergency-card';
    card.innerHTML =
      '<div class="cb-emg-icon"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="28" height="28"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg></div>' +
      '<div class="cb-emg-title">Emergency Assistance</div>' +
      '<div class="cb-emg-msg">Please do not wait for an online response. Contact emergency services immediately.</div>' +
      '<div class="cb-emg-section-label">24×7 Emergency Service</div>' +
      '<a href="tel:9646348877" class="cb-emg-call">96463-48877</a>' +
      '<a href="tel:9915148877" class="cb-emg-call">99151-48877</a>' +
      '<div class="cb-emg-section-label" style="margin-top:10px">24×7 Ambulance Service</div>' +
      '<a href="tel:9646348877" class="cb-emg-call" style="background:#b91c1c">96463-48877</a>' +
      (whatsapp ? '<a href="https://wa.me/' + escHtml(whatsapp) + '" target="_blank" rel="noopener noreferrer" class="cb-wa-btn" style="margin-top:6px">WhatsApp Hospital</a>' : '') +
      '<div class="cb-emg-addr">📍 Kalyan Hospital, Ludhiana, Punjab</div>';
    inputArea.appendChild(card);
    // Record the emergency contact as a partial inquiry
    answers['Service Category'] = 'Emergency Help';
    if (!submitted && Object.keys(answers).length > 0) submitAnswers(true);
  }

  function showContactScreen() {
    inputArea.innerHTML = '';
    var whatsapp = (settings && settings.whatsapp_number) || '';
    var card = document.createElement('div');
    card.className = 'cb-contact-card';
    card.innerHTML =
      '<div class="cb-contact-title">Talk to Our Team</div>' +
      '<div class="cb-contact-msg">Our hospital coordinators are here to help you directly.</div>' +
      '<div class="cb-contact-section-label">New Patients</div>' +
      '<a href="tel:919915048877" class="cb-contact-call">+91-99150-48877</a>' +
      '<div class="cb-contact-section-label" style="margin-top:4px">Old Patients</div>' +
      '<a href="tel:919814748877" class="cb-contact-call">+91-98147-48877</a>' +
      (whatsapp ? '<a href="https://wa.me/' + escHtml(whatsapp) + '" target="_blank" rel="noopener noreferrer" class="cb-wa-btn" style="margin-top:8px">WhatsApp Us</a>' : '') +
      '<div class="cb-contact-addr">📍 Kalyan Hospital, Ludhiana, Punjab<br>Monday – Saturday: 9 AM – 6 PM</div>';
    inputArea.appendChild(card);
    answers['Service Category'] = 'Talk to Staff';
    if (!submitted && Object.keys(answers).length > 0) submitAnswers(true);
  }

  function toggleWindow() {
    if (cbWindow.classList.contains('cb-hidden')) openWindow(); else closeWindow();
  }

  function openWindow() {
    bubble.style.display = 'none';
    cbWindow.classList.remove('cb-hidden');
    cbBtn.setAttribute('aria-label', 'Close chat');
    cbBtn.innerHTML = iconSvgRaw('close-white');
    if (messagesEl.children.length === 0 && allQuestions.length > 0) startChat();
  }

  function closeWindow() {
    cbWindow.classList.add('cb-hidden');
    cbBtn.setAttribute('aria-label', 'Open chat');
    var iconType = (settings && settings.chatbot_icon_type) || 'default';
    var iconUrl  = (settings && settings.chatbot_icon_url)  || '';
    setLauncherIcon(iconType, iconUrl);
  }

  function restartChat() {
    answers          = {};
    currentIndex     = 0;
    selectedCondition = null;
    selectedCategory  = null;
    submitted         = false;
    multiSelected    = [];
    chatHistory      = [];
    questions        = allQuestions.filter(function(q){ return q.condition_tag === 'all'; });
    messagesEl.innerHTML = '';
    inputArea.innerHTML  = '';
    if (inactivityTimer) { clearTimeout(inactivityTimer); inactivityTimer = null; }
    startChat();
  }

  function startChat() {
    currentIndex = 0;
    chatHistory  = [];
    showQuestion(0);
  }

  // ── History helpers ──
  function pushHistory(index) {
    if (goingBack) return;
    chatHistory.push({
      index:             index,
      questions:         questions.slice(),
      selectedCondition: selectedCondition,
      selectedCategory:  selectedCategory,
      answers:           Object.assign({}, answers),
      multiSelected:     multiSelected.slice(),
      msgCount:          messagesEl.children.length
    });
  }

  function goBack() {
    if (chatHistory.length === 0) return;
    var snap = chatHistory.pop();
    goingBack = true;
    // restore state
    questions         = snap.questions;
    selectedCondition = snap.selectedCondition;
    selectedCategory  = snap.selectedCategory;
    answers           = snap.answers;
    multiSelected     = snap.multiSelected;
    currentIndex      = snap.index;
    // trim DOM messages back to the snapshot count
    while (messagesEl.children.length > snap.msgCount) {
      messagesEl.removeChild(messagesEl.lastChild);
    }
    inputArea.innerHTML = '';
    // re-render the input for that question without re-adding the bot message
    renderInput(questions[snap.index], snap.index);
    goingBack = false;
  }

  function addBackButton() {
    if (chatHistory.length === 0) return;
    var btn = document.createElement('button');
    btn.className   = 'cb-back-btn';
    btn.innerHTML   = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:middle;margin-right:3px"><polyline points="15 18 9 12 15 6"/></svg>Back';
    btn.addEventListener('click', goBack);
    inputArea.appendChild(btn);
  }

  function showQuestion(index) {
    if (index >= questions.length) {
      if (!submitted) submitAnswers();
      return;
    }
    var q = questions[index];
    showTyping(function () {
      addBotMessage(q.question_text);
      renderInput(q, index);
      scrollBottom();
      if (q.field_type === 'thankyou' && !submitted) submitAnswers();
    });
  }

  function showTyping(callback) {
    var d = document.createElement('div');
    d.className = 'cb-msg bot';
    d.innerHTML = '<div class="cb-avatar">' + botAvatarSvg() + '</div><div class="cb-typing"><span></span><span></span><span></span></div>';
    messagesEl.appendChild(d);
    scrollBottom();
    setTimeout(function () { messagesEl.removeChild(d); callback(); }, 700);
  }

  function botAvatarSvg() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="' + PRIMARY + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>';
  }

  function addBotMessage(text) {
    var d = document.createElement('div');
    d.className = 'cb-msg bot';
    d.innerHTML = '<div class="cb-avatar">' + botAvatarSvg() + '</div><div class="cb-bubble">' + escHtml(text) + '</div>';
    messagesEl.appendChild(d);
    scrollBottom();
  }

  function addUserMessage(text) {
    var d = document.createElement('div');
    d.className = 'cb-msg user';
    d.innerHTML = '<div class="cb-bubble">' + escHtml(text) + '</div>';
    messagesEl.appendChild(d);
    scrollBottom();
  }

  function renderInput(q, index) {
    inputArea.innerHTML = '';

    // ── INFO ──
    if (q.field_type === 'info') {
      var nextQ = questions[index + 1];
      if (nextQ && nextQ.field_type === 'info') {
        setTimeout(function () {
          inputArea.innerHTML = '';
          currentIndex = index + 1;
          showQuestion(currentIndex);
        }, 50);
      } else {
        var infoWrap = document.createElement('div');
        infoWrap.style.cssText = 'display:flex;flex-direction:column;gap:10px';
        var chipOptions = (Array.isArray(q.options) && q.options.length > 0)
          ? q.options : ['Hi 👋', 'Hello', 'Yes, please help!'];
        var chips = document.createElement('div');
        chips.className = 'cb-options';
        chipOptions.forEach(function (opt) {
          var chip = document.createElement('button');
          chip.className = 'cb-opt-btn';
          chip.textContent = opt;
          chip.addEventListener('click', function () {
            addUserMessage(opt);
            inputArea.innerHTML = '';
            currentIndex = index + 1;
            resetInactivityTimer();
            showQuestion(currentIndex);
          });
          chips.appendChild(chip);
        });
        var row = document.createElement('div');
        row.className = 'cb-input-row';
        var inp = document.createElement('input');
        inp.type = 'text';
        inp.placeholder = 'Type a message...';
        var sendBtn = document.createElement('button');
        sendBtn.className = 'cb-send-btn';
        sendBtn.innerHTML = sendIconSvg();
        var go = function () {
          var val = inp.value.trim();
          if (val) addUserMessage(val);
          inputArea.innerHTML = '';
          currentIndex = index + 1;
          resetInactivityTimer();
          showQuestion(currentIndex);
        };
        sendBtn.addEventListener('click', go);
        inp.addEventListener('keydown', function (e) { resetInactivityTimer(); if (e.key === 'Enter') { e.preventDefault(); go(); } });
        row.appendChild(inp); row.appendChild(sendBtn);
        infoWrap.appendChild(chips); infoWrap.appendChild(row);
        inputArea.appendChild(infoWrap);
        setTimeout(function () { inp.focus(); }, 100);
      }
      return;
    }

    // ── CATEGORY SELECT (9 service options — main welcome menu) ──
    if (q.field_type === 'category_select') {
      var catOpts = Array.isArray(q.options) ? q.options : [];
      var catGrid = document.createElement('div');
      catGrid.className = 'cb-cat-grid';
      catOpts.forEach(function (opt) {
        var btn = document.createElement('button');
        btn.className = 'cb-cat-btn' + (opt.value === 'emergency' ? ' cb-cat-emergency' : '') + (opt.value === 'staff' ? ' cb-cat-staff' : '');
        btn.innerHTML =
          '<span class="cb-cat-icon">' + categoryIcon(opt.icon || opt.value) + '</span>' +
          '<span class="cb-cat-label">' + escHtml(opt.label) + '</span>';
        btn.addEventListener('click', function () {
          pushHistory(index);
          addUserMessage(opt.label);
          answers[q.question_text] = opt.label;
          inputArea.innerHTML = '';
          applyCategoryFilter(opt.value);
          if (opt.value !== 'emergency' && opt.value !== 'staff') {
            currentIndex = index + 1;
            resetInactivityTimer();
            showQuestion(currentIndex);
          }
        });
        catGrid.appendChild(btn);
      });
      inputArea.appendChild(catGrid);
      addBackButton();
      return;
    }

    // ── CONDITION SELECT (sub-selector shown after joint_bone or back_neck is chosen) ──
    if (q.field_type === 'condition_select') {
      var opts = Array.isArray(q.options) ? q.options : [];
      var grid = document.createElement('div');
      grid.className = 'cb-cond-grid';
      opts.forEach(function (opt) {
        var btn = document.createElement('button');
        btn.className = 'cb-cond-btn';
        btn.innerHTML =
          '<span class="cb-cond-icon">' + conditionIcon(opt.icon || opt.value) + '</span>' +
          '<span class="cb-cond-label">' + escHtml(opt.label) + '</span>';
        btn.addEventListener('click', function () {
          pushHistory(index);
          addUserMessage(opt.label);
          answers[q.question_text] = opt.label;
          inputArea.innerHTML = '';
          // Apply branch filter
          applyConditionFilter(opt.value);
          currentIndex = index + 1;
          resetInactivityTimer();
          showQuestion(currentIndex);
        });
        grid.appendChild(btn);
      });
      inputArea.appendChild(grid);
      addBackButton();
      return;
    }

    // ── THANK YOU ──
    if (q.field_type === 'thankyou') {
      if (settings.whatsapp_number) {
        var wrap = document.createElement('div');
        wrap.style.padding = '8px 0';
        var wa = document.createElement('a');
        wa.className = 'cb-wa-btn';
        wa.href = 'https://wa.me/' + settings.whatsapp_number;
        wa.target = '_blank';
        wa.rel = 'noopener noreferrer';
        wa.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="#fff"><path d="M.057 24l1.687-6.163C.635 16.147 0 14.132 0 12.001 0 5.373 5.373 0 12 0s12 5.373 12 12c0 6.628-5.373 12-12 12a11.966 11.966 0 0 1-5.82-1.51L.057 24zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.149-.173.198-.297.297-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413z"/></svg> Chat on WhatsApp';
        wrap.appendChild(wa);
        inputArea.appendChild(wrap);
      }
      return;
    }

    // ── MULTICHOICE ──
    if (q.field_type === 'multichoice') {
      var wrap2 = document.createElement('div'); wrap2.className = 'cb-options';
      (q.options || []).forEach(function (opt) {
        var btn = document.createElement('button'); btn.className = 'cb-opt-btn'; btn.textContent = opt;
        btn.addEventListener('click', function () {
          var isOther = opt.toLowerCase().indexOf('other') === 0 || opt.toLowerCase().indexOf('specify') !== -1;
          if (isOther) {
            wrap2.style.display = 'none';
            var otherWrap = document.createElement('div'); otherWrap.className = 'cb-other-wrap';
            var otherInput = document.createElement('input');
            otherInput.type = 'text'; otherInput.className = 'cb-input'; otherInput.placeholder = 'Please specify...'; otherInput.autofocus = true;
            var otherBtn = document.createElement('button'); otherBtn.className = 'cb-send-btn'; otherBtn.textContent = 'Send';
            otherBtn.addEventListener('click', function () {
              var val = otherInput.value.trim();
              if (!val) { otherInput.focus(); return; }
              advance(index, val);
            });
            otherInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); otherBtn.click(); } });
            otherWrap.appendChild(otherInput); otherWrap.appendChild(otherBtn);
            inputArea.appendChild(otherWrap);
            otherInput.focus();
            return;
          }
          advance(index, opt);
        });
        wrap2.appendChild(btn);
      });
      inputArea.appendChild(wrap2);
      addBackButton();
      return;
    }

    // ── YES / NO ──
    if (q.field_type === 'yesno') {
      var wrap3 = document.createElement('div'); wrap3.className = 'cb-options';
      ['Yes', 'No'].forEach(function (opt) {
        var btn = document.createElement('button'); btn.className = 'cb-opt-btn'; btn.textContent = opt;
        btn.addEventListener('click', function () { advance(index, opt); });
        wrap3.appendChild(btn);
      });
      inputArea.appendChild(wrap3);
      addBackButton();
      return;
    }

    // ── SCALE ──
    if (q.field_type === 'scale') {
      var swrap = document.createElement('div'); swrap.className = 'cb-scale-wrap';
      var sbtns = document.createElement('div'); sbtns.className = 'cb-scale-btns';
      var min = parseInt(q.scale_min) || 1, max = parseInt(q.scale_max) || 10;
      for (var v = min; v <= max; v++) {
        (function (val) {
          var btn = document.createElement('button'); btn.className = 'cb-scale-btn'; btn.textContent = val;
          btn.addEventListener('click', function () {
            sbtns.querySelectorAll('.cb-scale-btn').forEach(function(b){ b.classList.remove('selected'); });
            btn.classList.add('selected');
            setTimeout(function(){ advance(index, String(val)); }, 200);
          });
          sbtns.appendChild(btn);
        })(v);
      }
      var slabels = document.createElement('div'); slabels.className = 'cb-scale-labels';
      slabels.innerHTML = '<span>' + escHtml(q.scale_min_label || '') + '</span><span>' + escHtml(q.scale_max_label || '') + '</span>';
      swrap.appendChild(sbtns); swrap.appendChild(slabels); inputArea.appendChild(swrap);
      addBackButton();
      return;
    }

    // ── MULTISELECT ──
    if (q.field_type === 'multiselect') {
      multiSelected = [];
      var mswrap = document.createElement('div'); mswrap.style.cssText = 'display:flex;flex-direction:column;gap:8px';
      var msBtns = document.createElement('div'); msBtns.className = 'cb-options';
      (q.options || []).forEach(function (opt) {
        var btn = document.createElement('button'); btn.className = 'cb-opt-btn'; btn.textContent = opt;
        btn.addEventListener('click', function () {
          var idx = multiSelected.indexOf(opt);
          if (idx === -1) { multiSelected.push(opt); btn.classList.add('selected'); }
          else            { multiSelected.splice(idx, 1); btn.classList.remove('selected'); }
        });
        msBtns.appendChild(btn);
      });
      var nextBtn = document.createElement('button'); nextBtn.className = 'cb-next-btn'; nextBtn.textContent = 'Next →';
      nextBtn.addEventListener('click', function () {
        if (q.is_required && multiSelected.length === 0) { nextBtn.style.outline = '2px solid red'; return; }
        advance(index, multiSelected.length ? multiSelected.join(', ') : 'Skipped');
      });
      mswrap.appendChild(msBtns); mswrap.appendChild(nextBtn); inputArea.appendChild(mswrap);
      addBackButton();
      return;
    }

    // ── TEXT / EMAIL / TEL / NUMBER / TEXTAREA ──
    var row2 = document.createElement('div'); row2.className = 'cb-input-row';
    var inputEl;
    if (q.field_type === 'textarea') {
      inputEl = document.createElement('textarea'); inputEl.rows = 3;
    } else {
      inputEl = document.createElement('input');
      inputEl.type = q.field_type === 'email' ? 'email' : q.field_type === 'tel' ? 'tel' : q.field_type === 'number' ? 'number' : 'text';
    }
    inputEl.placeholder = q.is_required ? 'Type here...' : 'Optional — press Send to skip';

    var sb = document.createElement('button'); sb.className = 'cb-send-btn'; sb.innerHTML = sendIconSvg();
    var errMsg = document.createElement('div');
    errMsg.style.cssText = 'color:#E63946;font-size:12px;margin-top:4px;display:none';
    var send = function () {
      var val = inputEl.value.trim();
      errMsg.style.display = 'none';
      inputEl.style.borderColor = '';

      if (q.is_required && !val) {
        inputEl.style.borderColor = '#E63946';
        errMsg.textContent = 'This field is required.';
        errMsg.style.display = 'block';
        inputEl.focus(); return;
      }

      if (q.field_type === 'tel' && val) {
        var digits = val.replace(/[\s\-\+\(\)]/g, '');
        if (!/^\d{10,15}$/.test(digits)) {
          inputEl.style.borderColor = '#E63946';
          errMsg.textContent = 'Please enter a valid mobile number (10–15 digits).';
          errMsg.style.display = 'block';
          inputEl.focus(); return;
        }
        val = digits;
      }

      if (q.field_type === 'email' && val) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
          inputEl.style.borderColor = '#E63946';
          errMsg.textContent = 'Please enter a valid email address (e.g. name@example.com).';
          errMsg.style.display = 'block';
          inputEl.focus(); return;
        }
      }

      advance(index, val || 'Skipped');
    };
    sb.addEventListener('click', send);
    inputEl.addEventListener('keydown', function (e) { resetInactivityTimer(); if (e.key === 'Enter' && q.field_type !== 'textarea') { e.preventDefault(); send(); } });
    row2.appendChild(inputEl); row2.appendChild(sb);
    inputArea.appendChild(row2);
    inputArea.appendChild(errMsg);
    addBackButton();
    setTimeout(function () { inputEl.focus(); }, 100);
  }

  function sendIconSvg() {
    return '<svg viewBox="0 0 24 24" fill="#fff" xmlns="http://www.w3.org/2000/svg"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>';
  }

  function advance(index, answer) {
    pushHistory(index);
    var q = questions[index];
    if (answer !== null && q.field_type !== 'thankyou') {
      answers[q.question_text] = answer;
      if (q.field_type !== 'info') addUserMessage(answer);
    }
    inputArea.innerHTML = '';
    currentIndex = index + 1;
    resetInactivityTimer();
    showQuestion(currentIndex);
  }

  function resetInactivityTimer() {
    if (submitted) return;
    if (inactivityTimer) clearTimeout(inactivityTimer);
    if (Object.keys(answers).length === 0) return;
    inactivityTimer = setTimeout(function () {
      if (!submitted && Object.keys(answers).length > 0) submitAnswers(true);
    }, INACTIVITY_MS);
  }

  function submitAnswers(partial) {
    if (submitted) return;
    submitted = true;
    if (inactivityTimer) clearTimeout(inactivityTimer);
    var xhr = new XMLHttpRequest();
    xhr.open('POST', handlerUrl + '?action=submit', true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.onreadystatechange = function () {
      if (xhr.readyState === 4 && xhr.status !== 200) submitted = false;
    };
    xhr.send(JSON.stringify({ session_id: 'sess_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9), answers: answers, partial: partial ? true : false, condition: selectedCondition, category: selectedCategory }));
  }

  function scrollBottom() {
    if (!messagesEl) return;
    messagesEl.scrollTop = messagesEl.scrollHeight;
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(function () {
        messagesEl.scrollTop = messagesEl.scrollHeight;
      });
    }
  }

  function escHtml(str) {
    return String(str)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
      .replace(/\n/g,'<br>');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
