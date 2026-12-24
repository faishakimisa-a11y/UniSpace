// UniSpace connects the Assignment 1 interface to the PHP API.
(() => {
  'use strict';
  let currentUser = null,
    csrf = '',
    today = '',
    tomorrow = '',
    campusHour = 0;
  let facilityData = [],
    reservations = [],
    favorites = new Set(),
    available = {};
  let reservationFilter = 'upcoming',
    selectedFacility = null,
    slotRequest = 0;
  const icon = (name) => `<svg aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  const hourLabel = (hour) => `${hour % 12 || 12}:00 ${hour >= 12 ? 'PM' : 'AM'}`;
  const isUpcoming = (item) =>
    item.status === 'Confirmed' && (item.date > today || (item.date === today && item.hour > campusHour));
  const safe = (text) => {
    const el = document.createElement('div');
    el.textContent = text;
    return el.innerHTML;
  };
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const dateFromISO = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const formatDate = (iso, options = { weekday: 'short', month: 'short', day: 'numeric' }) =>
    dateFromISO(iso).toLocaleDateString('en-US', options);
  const initials = (name) =>
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');
  const facilityFor = (id) =>
    facilityData.find((item) => item.id === id) || {
      name: 'Campus space',
      building: 'University campus',
      capacity: 0,
      img: ''
    };

  // GET reads the current session or available hours. Every write includes a form token.
  async function api(action, fields = null) {
    const options = { cache: 'no-store' };
    if (fields !== null) {
      options.method = 'POST';
      options.headers = { 'X-CSRF-Token': csrf };
      options.body = new URLSearchParams(fields);
    }
    let response, data;
    try {
      response = await fetch('api/index.php?action=' + action, options);
      data = await response.json();
    } catch {
      throw new Error('Cannot reach PHP. Start Apache and MySQL and open http://localhost/UniSpace/.');
    }
    if (!response.ok) {
      if (response.status === 401 && currentUser) {
        signedOut();
        start();
      }
      const error = new Error(data.error || 'Request failed.');
      error.field = data.field;
      error.status = response.status;
      throw error;
    }
    if (data.csrf) csrf = data.csrf;
    return data;
  }
  function update(data) {
    currentUser = data.user;
    today = data.today;
    tomorrow = data.tomorrow;
    campusHour = data.hour;
    facilityData = data.facilities.map((row) => ({
      ...row,
      amenities: row.amenities.split(','),
      img: 'assets/photos/' + encodeURIComponent(row.photo)
    }));
    reservations = data.reservations.map((row) => ({
      ...row,
      hour: Number(row.hour),
      time: hourLabel(Number(row.hour))
    }));
    favorites = new Set(data.favourites);
    available = data.available;
    const total = facilityData.length,
      free = facilityData.filter((f) => available[f.id]?.length).length;
    $('#space-count').textContent = total;
    $('#free-count').textContent = free;
    $('#total-count').textContent = ' / ' + total;
    $('#fav-count').textContent = favorites.size;
    $('.availability-bar i').style.width = (100 * free) / (total || 1) + '%';
    $('#availability-info').textContent = free ? 'With future slots' : 'Try tomorrow';
    $('#today-label').textContent = formatDate(today);
    $('#dashboard-date').textContent = formatDate(today, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    }).toUpperCase();
    $('#greeting').textContent =
      campusHour < 12 ? 'Good morning' : campusHour < 18 ? 'Good afternoon' : 'Good evening';
    $('#joined').textContent = currentUser.joined;
    applyUser();
    renderFacilities();
    renderReservations();
  }
  function rememberEmail() {
    try {
      const email = localStorage.getItem('unispace-email') || '';
      $('#login-email').value = email;
      $('#remember-me').checked = !!email;
    } catch {}
  }
  function signedOut() {
    currentUser = null;
    reservations = [];
    favorites.clear();
    available = {};
    if ($('#booking-dialog').open) $('#booking-dialog').close();
    for (const form of $$('form')) form.reset();
    $('#toast-region').replaceChildren();
    $('#reservation-list').replaceChildren();
    $('#next-booking-card').replaceChildren();
    for (const id of [
      'welcome-name',
      'sidebar-name',
      'top-profile-name',
      'profile-display-name',
      'profile-display-email',
      'profile-display-id'
    ])
      $('#' + id).textContent = '';
    $('#sidebar').classList.remove('open');
    $('#sidebar-scrim').classList.remove('visible');
    clearBrowseFilters();
    chooseTab('upcoming');
    rememberEmail();
    history.replaceState({}, '', '#login');
    showAuth('login');
  }
  async function start() {
    try {
      const data = await api('state');
      $('#connection').textContent = '';
      if (data.user) update(data);
      else rememberEmail();
      route();
    } catch (error) {
      showAuth('login');
      $('#connection').textContent = error.message;
    }
  }
  function route() {
    const target = location.hash.slice(1);
    if (!currentUser) {
      showAuth(target === 'register' ? 'register' : 'login');
      return;
    }
    navigate(target || 'dashboard', false);
  }
  function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast ${type === 'error' ? 'error' : ''}`;
    toast.innerHTML = `${icon(type === 'error' ? 'info' : 'check')}<span>${safe(message)}</span>`;
    $('#toast-region').append(toast);
    window.setTimeout(() => toast.remove(), 3600);
  }

  function navigate(page, updateHash = true) {
    if (!currentUser) {
      showAuth('login');
      return;
    }
    const target = document.getElementById(`page-${page}`) ? page : 'dashboard';
    if (updateHash) history.pushState({ page: target }, '', `#${target}`);
    $('#auth-view').hidden = true;
    $('#app-view').hidden = false;
    $$('.page-section').forEach((section) => {
      const active = section.id === `page-${target}`;
      section.hidden = !active;
      section.classList.toggle('active', active);
    });
    $$('.nav-link').forEach((link) => link.classList.toggle('active', link.dataset.page === target));
    $('#breadcrumb-current').textContent = $(`#page-${target}`).dataset.title;
    $('#sidebar').classList.remove('open');
    $('#sidebar-scrim').classList.remove('visible');
    $('#menu-toggle').setAttribute('aria-expanded', 'false');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (target === 'browse') renderFacilities();
    if (target === 'reservations') renderReservations();
    if (target === 'profile') syncProfileForm();
  }

  function showAuth(mode = 'login') {
    $('#app-view').hidden = true;
    $('#auth-view').hidden = false;
    clearFormErrors($('#auth-view'));
    $('#login-password').value = '';
    $('#register-password').value = '';
    $('#register-confirm').value = '';
    const register = mode === 'register';
    $('#login-form-wrap').hidden = register;
    $('#register-form-wrap').hidden = !register;
    $('#auth-switch-copy').textContent = register ? 'Already have an account?' : 'New to UniSpace?';
    $('#auth-switch-button').textContent = register ? 'Sign in' : 'Create account';
    window.scrollTo(0, 0);
  }

  function applyUser() {
    const first = currentUser.name.trim().split(/\s+/)[0] || 'there';
    const initialsValue = initials(currentUser.name) || 'U';
    $('#welcome-name').textContent = first;
    $('#sidebar-name').textContent = currentUser.name;
    $('#top-profile-name').textContent = currentUser.name;
    $('#sidebar-avatar').textContent = initialsValue;
    $('#top-avatar').textContent = initialsValue;
    $('#profile-avatar').textContent = initialsValue;
    $('#profile-display-name').textContent = currentUser.name;
    $('#profile-display-email').textContent = currentUser.email;
    $('#profile-display-id').textContent = currentUser.id;
    syncProfileForm();
  }

  function syncProfileForm() {
    if (!currentUser) return;
    $('#profile-current').value = '';
    $('#profile-error').textContent = '';
    $('#profile-name').value = currentUser.name;
    $('#profile-id').value = currentUser.id;
    $('#profile-email').value = currentUser.email;
    $('#profile-password').value = '';
    $('#profile-confirm').value = '';
  }

  function renderFacilityCard(facility) {
    const favorite = favorites.has(facility.id);
    return `<article class="facility-card"><div class="facility-image" style="background-image:url('${facility.img}')"><span class="facility-category">${safe(facility.category)}</span><button class="favorite-button ${favorite ? 'is-favorite' : ''}" type="button" data-favorite="${facility.id}" aria-label="${favorite ? 'Remove' : 'Add'} ${safe(facility.name)} ${favorite ? 'from' : 'to'} favourites" aria-pressed="${favorite}">${icon('heart')}</button><span class="facility-building">${icon('pin')}${safe(facility.building)}</span></div><div class="facility-info"><div class="facility-title-row"><h3>${safe(facility.name)}</h3><span class="availability-label ${available[facility.id]?.length ? '' : 'later'}">${available[facility.id]?.length ? 'Today' : 'Future dates'}</span></div><div class="facility-features">${facility.amenities
      .slice(0, 3)
      .map((item) => `<span class="feature-chip">${safe(item)}</span>`)
      .join(
        ''
      )}</div><div class="facility-card-bottom"><span class="facility-capacity">${icon('users')} Up to ${facility.capacity}</span><button class="button button-primary" type="button" data-book="${facility.id}">Book now ${icon('arrow')}</button></div></div></article>`;
  }

  function getFilteredFacilities() {
    const query = ($('#facility-search').value || '').trim().toLowerCase();
    const category = $('input[name="category"]:checked')?.value || 'all';
    const capacities = $$('input[name="capacity"]:checked').map((input) => input.value);
    const amenities = $$('input[name="amenity"]:checked').map((input) => input.value);
    let list = facilityData.filter((facility) => {
      const textMatch =
        !query ||
        `${facility.name} ${facility.building} ${facility.category} ${facility.amenities.join(' ')}`
          .toLowerCase()
          .includes(query);
      const categoryMatch = category === 'all' || facility.category === category;
      const capacityMatch =
        !capacities.length ||
        capacities.some((group) =>
          group === 'small'
            ? facility.capacity <= 6
            : group === 'medium'
              ? facility.capacity >= 7 && facility.capacity <= 20
              : facility.capacity > 20
        );
      const amenityMatch = amenities.every((amenity) =>
        facility.amenities.some((item) => item.toLowerCase().includes(amenity))
      );
      return textMatch && categoryMatch && capacityMatch && amenityMatch;
    });
    const sort = $('#sort-spaces').value;
    if (sort === 'saved') list = list.filter((f) => favorites.has(f.id));
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'capacity') list.sort((a, b) => a.capacity - b.capacity);
    const filterCount = (category !== 'all' ? 1 : 0) + capacities.length + amenities.length;
    $('#filter-count').hidden = filterCount === 0;
    $('#filter-count').textContent = filterCount;
    return list;
  }

  function renderFacilities() {
    const facilities = getFilteredFacilities();
    $('#facility-grid').innerHTML = facilities.map(renderFacilityCard).join('');
    $('#browse-result-count').textContent =
      `${facilities.length} ${facilities.length === 1 ? 'space' : 'spaces'}`;
    $('#browse-empty').hidden = facilities.length !== 0;
    $('#facility-grid').hidden = facilities.length === 0;
  }

  function renderDashboardBooking() {
    const next = reservations
      .filter(isUpcoming)
      .sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour)[0];
    const upcoming = reservations.filter(isUpcoming).length;
    $('#upcoming-stat').textContent = upcoming;
    $('#next-booking-label').innerHTML = next
      ? `${formatDate(next.date)} <span>· ${next.time}</span>`
      : 'No bookings yet';
    if (!next) {
      $('#next-booking-card').innerHTML =
        '<div class="empty-booking">Book a space to see your next reservation here.</div>';
      return;
    }
    const facility = facilityFor(next.facilityId);
    const date = dateFromISO(next.date);
    $('#next-booking-card').innerHTML =
      `<div class="booking-date-block"><span>${date.toLocaleDateString('en-US', { month: 'short' })}</span><strong>${date.getDate()}</strong></div><div class="next-booking-copy"><strong>${safe(facility.name)}</strong><small>${next.time} <span>·</span> ${safe(facility.building)}</small></div><span class="booking-status">${next.status}</span>`;
  }

  function renderReservations() {
    const ordered = reservationFilter === 'upcoming' ? [...reservations] : [...reservations].reverse();
    const filtered = ordered.filter((item) =>
      reservationFilter === 'all'
        ? true
        : reservationFilter === 'past'
          ? !isUpcoming(item)
          : isUpcoming(item)
    );
    $('#reservation-list').innerHTML = filtered
      .map((item) => {
        const facility = facilityFor(item.facilityId),
          date = dateFromISO(item.date),
          past = !isUpcoming(item);
        const statusClass = item.status.toLowerCase();
        return `<article class="reservation-item ${past ? 'reservation-past' : ''}"><div class="reservation-date"><span>${date.toLocaleDateString('en-US', { month: 'short' })}</span><strong>${date.getDate()}</strong></div><div class="reservation-main"><strong>${safe(facility.name)}</strong><small class="reservation-location">${icon('pin')}${safe(facility.building)}</small>${item.note ? `<small class="booking-note">${safe(item.note)}</small>` : ''}</div><div class="reservation-time"><strong>${formatDate(item.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</strong><small>${item.time} <span>·</span> 1 hour</small></div><span class="status-pill ${statusClass}">${item.status}</span><div class="reservation-actions">${isUpcoming(item) ? `<button class="cancel-booking" type="button" data-cancel="${item.id}">Cancel</button>` : ''}</div></article>`;
      })
      .join('');
    $('#reservation-list').hidden = filtered.length === 0;
    $('#reservations-empty').hidden = filtered.length !== 0;
    $('#reservation-total').textContent = reservations.length;
    $('#reservation-confirmed').textContent = reservations.filter(
      (item) => item.status === 'Confirmed' && isUpcoming(item)
    ).length;
    $('#reservation-cancelled').textContent = reservations.filter(
      (item) => item.status === 'Cancelled'
    ).length;
    $('#tab-upcoming-count').textContent = reservations.filter(isUpcoming).length;
    $('#available-nav-count').textContent = facilityData.length;
    renderDashboardBooking();
  }

  function openBooking(id) {
    selectedFacility = facilityFor(id);
    $('#booking-title').textContent = selectedFacility.name;
    $('#booking-facility-meta').textContent =
      selectedFacility.building + ' · Up to ' + selectedFacility.capacity + ' people';
    $('#booking-modal-image').style.backgroundImage =
      `linear-gradient(0deg,#102a4555,transparent),url('${selectedFacility.img}')`;
    $('#booking-date').min = today;
    $('#booking-date').value = tomorrow;
    $('#booking-note').value = '';
    clearFormErrors($('#booking-form'));
    $('#booking-dialog').showModal();
    loadHours();
  }
  async function loadHours() {
    const n = ++slotRequest;
    const box = $('#time-slots'),
      date = $('#booking-date').value;
    $('#booking-time').value = '';
    clearFormErrors($('#booking-form'));
    box.textContent = 'Checking available times…';
    box.setAttribute('aria-busy', 'true');
    try {
      const data = await api('slots&date=' + encodeURIComponent(date));
      if (n !== slotRequest) return;
      const free = data.available[selectedFacility.id] || [];
      box.innerHTML = Array.from({ length: 8 }, (_, i) => i + 9)
        .map(
          (hour) =>
            `<button class="time-slot" type="button" data-hour="${hour}" aria-pressed="false" ${free.includes(hour) ? '' : 'disabled'}>${hourLabel(hour)}</button>`
        )
        .join('');
      if (!free.length)
        fieldError('booking-time', 'No times remain for this day. Please choose another date.');
    } catch (error) {
      if (n === slotRequest) {
        box.textContent = '';
        fieldError('booking-date', error.message);
      }
    } finally {
      if (n === slotRequest) box.removeAttribute('aria-busy');
    }
  }
  function fieldError(id, message) {
    const node = $(`[data-error-for="${id}"]`);
    if (node) node.textContent = message;
  }

  function clearFormErrors(form) {
    $$('.field-error', form).forEach((node) => (node.textContent = ''));
  }

  function validEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
  }

  function chooseTab(value) {
    reservationFilter = value;
    for (const tab of $$('.reservation-tab')) {
      const active = tab.dataset.resFilter === value;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
    }
    if (currentUser) renderReservations();
  }
  document.addEventListener('click', async (event) => {
    const target = event.target.closest(
      '[data-page],[data-book],[data-favorite],[data-cancel],[data-hour]'
    );
    if (!target) return;
    event.preventDefault();
    if (!currentUser) {
      showAuth('login');
      return;
    }
    const d = target.dataset;
    if (d.page) {
      if (d.saved) {
        clearBrowseFilters();
        $('#sort-spaces').value = 'saved';
      } else if (d.page === 'browse' && $('#sort-spaces').value === 'saved')
        $('#sort-spaces').value = 'recommended';
      navigate(d.page);
      return;
    }
    if (d.book) {
      openBooking(d.book);
      return;
    }
    if (d.hour) {
      for (const button of $$('.time-slot')) {
        button.classList.toggle('selected', button === target);
        button.setAttribute('aria-pressed', String(button === target));
      }
      $('#booking-time').value = d.hour;
      fieldError('booking-time', '');
      return;
    }
    target.disabled = true;
    try {
      if (d.favorite) {
        const save = favorites.has(d.favorite) ? 0 : 1;
        update(await api('favourite', { facility: d.favorite, save }));
        showToast(save ? 'Saved to your favourites.' : 'Removed from your favourites.');
      } else if (d.cancel) {
        const row = reservations.find((item) => String(item.id) === d.cancel);
        if (
          !row ||
          !confirm(`Cancel ${facilityFor(row.facilityId).name} on ${formatDate(row.date)} at ${row.time}?`)
        )
          return;
        update(await api('cancel', { booking: d.cancel }));
        showToast('Reservation cancelled. See History for details.');
      }
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      target.disabled = false;
    }
  });
  $('#auth-switch-button').addEventListener('click', () => {
    const next = $('#register-form-wrap').hidden ? 'register' : 'login';
    history.pushState({}, '', '#' + next);
    showAuth(next);
  });
  $('#forgot-link').addEventListener('click', (event) => {
    event.preventDefault();
    showToast('Contact your university IT team for password help.');
  });
  $('#logout-button').addEventListener('click', async () => {
    try {
      await api('logout', {});
      signedOut();
      showToast('You have signed out.');
    } catch (error) {
      showToast(error.message, 'error');
    }
  });
  for (const action of ['login', 'register', 'profile']) {
    const form = $('#' + action + '-form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFormErrors(form);
      const submit = $('[type=submit]', form);
      if (submit.disabled) return;
      submit.disabled = true;
      const fields = Object.fromEntries(new FormData(form));
      try {
        if (!csrf) await api('state');
        const result = await api(action, fields);
        if (action === 'login') {
          try {
            if ($('#remember-me').checked) localStorage.setItem('unispace-email', fields.email);
            else localStorage.removeItem('unispace-email');
          } catch {}
        }
        update(result);
        if (action !== 'profile') {
          $('#login-form').reset();
          $('#register-form').reset();
          history.replaceState({}, '', '#dashboard');
          navigate('dashboard', false);
        }
        showToast(
          action === 'register'
            ? 'Your UniSpace account is ready.'
            : action === 'login'
              ? 'Welcome back to UniSpace.'
              : 'Profile updated.'
        );
      } catch (error) {
        if (error.status === 403 && !currentUser) {
          await start();
          showToast('Session updated. Please try again.', 'error');
        } else if (action === 'profile') $('#profile-error').textContent = error.message;
        else if (error.field) fieldError(action + '-' + error.field, error.message);
        else showToast(error.message, 'error');
      } finally {
        submit.disabled = false;
      }
    });
  }
  $('#profile-form').addEventListener('reset', () => window.setTimeout(syncProfileForm, 0));
  $('#hero-search').addEventListener('submit', (event) => {
    event.preventDefault();
    const term = $('#hero-search-input').value.trim();
    clearBrowseFilters();
    $('#facility-search').value = term;
    navigate('browse');
    renderFacilities();
  });
  $('#facility-search').addEventListener('input', renderFacilities);
  $('#sort-spaces').addEventListener('change', renderFacilities);
  $$('input[name="category"],input[name="capacity"],input[name="amenity"]').forEach((control) =>
    control.addEventListener('change', renderFacilities)
  );
  function clearBrowseFilters() {
    $('#sort-spaces').value = 'recommended';
    $('#facility-search').value = '';
    $('#hero-search-input').value = '';
    $('input[name="category"][value="all"]').checked = true;
    $$('input[name="capacity"],input[name="amenity"]').forEach((input) => (input.checked = false));
    renderFacilities();
  }
  $('#clear-filters').addEventListener('click', clearBrowseFilters);
  $('#empty-clear').addEventListener('click', clearBrowseFilters);
  // Keep the filter button working when the layout changes from desktop to mobile.
  const narrowScreen = window.matchMedia('(max-width: 860px)');
  function displayFilters(show) {
    $('#filters-panel').classList.toggle('open', show);
    $('.browse-layout').classList.toggle('compact', !show);
    $('#filter-toggle').setAttribute('aria-expanded', String(show));
  }
  displayFilters(!narrowScreen.matches);
  narrowScreen.addEventListener('change', () => displayFilters(!narrowScreen.matches));
  $('#filter-toggle').addEventListener('click', () => {
    displayFilters($('#filter-toggle').getAttribute('aria-expanded') !== 'true');
  });

  $$('.reservation-tab').forEach((tab) =>
    tab.addEventListener('click', () => chooseTab(tab.dataset.resFilter))
  );
  $('#booking-date').addEventListener('change', loadHours);
  $('#booking-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const hour = $('#booking-time').value,
      date = $('#booking-date').value;
    if (!hour) {
      fieldError('booking-time', 'Choose a free time to continue.');
      return;
    }
    const button = $('#booking-form [type=submit]');
    if (button.disabled) return;
    button.disabled = true;
    try {
      update(
        await api('book', { facility: selectedFacility.id, date, hour, note: $('#booking-note').value })
      );
      $('#booking-dialog').close();
      chooseTab('upcoming');
      navigate('reservations');
      showToast(`Reserved ${selectedFacility.name} for ${formatDate(date)} at ${hourLabel(+hour)}.`);
    } catch (error) {
      if (error.status === 409) await loadHours();
      fieldError(error.field === 'date' ? 'booking-date' : 'booking-time', error.message);
    } finally {
      button.disabled = false;
    }
  });
  $('#contact-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const name = $('#contact-name').value.trim(),
      email = $('#contact-email').value.trim(),
      subject = $('#contact-subject').value,
      message = $('#contact-message').value.trim();
    if (name.length < 2) {
      showToast('Please enter your name.', 'error');
      $('#contact-name').focus();
      return;
    }
    if (!validEmail(email)) {
      showToast('Please enter a valid email address.', 'error');
      $('#contact-email').focus();
      return;
    }
    if (!subject) {
      showToast('Please choose a message topic.', 'error');
      $('#contact-subject').focus();
      return;
    }
    if (message.length < 10) {
      showToast('Please add a little more detail to your message.', 'error');
      $('#contact-message').focus();
      return;
    }
    location.href =
      'mailto:spaces@university.edu.my?subject=' +
      encodeURIComponent(subject) +
      '&body=' +
      encodeURIComponent(name + ' <' + email + '>\n\n' + message);
  });
  $('#notification-button').addEventListener('click', () =>
    showToast(`Upcoming reservations: ${reservations.filter(isUpcoming).length}.`)
  );
  $('#download-calendar').addEventListener('click', () => {
    const items = reservations.filter(isUpcoming);
    if (!items.length) {
      showToast('You have no upcoming reservations to add.', 'error');
      return;
    }
    const escapeText = (value) => value.replace(/[\\,;]/g, '\\$&').replace(/\n/g, '\\n');
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//UniSpace//Campus Reservations//EN',
      ...items.flatMap((item) => {
        const d = item.date.replaceAll('-', '');
        const [hourRaw, minuteRaw] = item.time.replace(' AM', '').replace(' PM', '').split(':').map(Number);
        let hour = (hourRaw % 12) + (item.time.endsWith('PM') ? 12 : 0);
        const start = `${d}T${String(hour).padStart(2, '0')}${String(minuteRaw).padStart(2, '0')}00`;
        const endDate = new Date(
          `${item.date}T${String(hour).padStart(2, '0')}:${String(minuteRaw).padStart(2, '0')}:00`
        );
        endDate.setHours(endDate.getHours() + 1);
        const end = `${item.date.replaceAll('-', '')}T${String(endDate.getHours()).padStart(2, '0')}${String(endDate.getMinutes()).padStart(2, '0')}00`;
        const facility = facilityFor(item.facilityId);
        return [
          'BEGIN:VEVENT',
          `UID:${item.id}@unispace.local`,
          `DTSTAMP:${new Date()
            .toISOString()
            .replace(/[-:]/g, '')
            .replace(/\.\d{3}/, '')}`,
          `DTSTART;TZID=Asia/Kuala_Lumpur:${start}`,
          `DTEND;TZID=Asia/Kuala_Lumpur:${end}`,
          `SUMMARY:${escapeText(facility.name)}`,
          `LOCATION:${escapeText(facility.building)}`,
          'END:VEVENT'
        ];
      }),
      'END:VCALENDAR'
    ].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' }),
      url = URL.createObjectURL(blob),
      link = document.createElement('a');
    link.href = url;
    link.download = 'unispace-reservations.ics';
    link.click();
    URL.revokeObjectURL(url);
    showToast('Your campus bookings are ready for your calendar.');
  });
  $('#menu-toggle').addEventListener('click', () => {
    const opened = $('#sidebar').classList.toggle('open');
    $('#sidebar-scrim').classList.toggle('visible', opened);
    $('#menu-toggle').setAttribute('aria-expanded', String(opened));
  });
  $('#sidebar-scrim').addEventListener('click', () => {
    $('#sidebar').classList.remove('open');
    $('#sidebar-scrim').classList.remove('visible');
    $('#menu-toggle').setAttribute('aria-expanded', 'false');
  });
  window.addEventListener('popstate', route);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && $('#sidebar').classList.contains('open')) {
      $('#sidebar').classList.remove('open');
      $('#sidebar-scrim').classList.remove('visible');
      $('#menu-toggle').setAttribute('aria-expanded', 'false');
    }
  });

  window.addEventListener('keydown', (event) => {
    if (
      currentUser &&
      !$('#booking-dialog').open &&
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === 'k'
    ) {
      event.preventDefault();
      navigate('browse');
      $('#facility-search').focus();
    }
  });
  // Check for a sign-out or an account change from another tab.
  async function refreshSession() {
    if (!currentUser || document.hidden) return;
    const previous = csrf;
    try {
      const data = await api('state');
      if (!currentUser) return;
      if (!data.user) {
        signedOut();
        return;
      }
      if (data.csrf !== previous) {
        if ($('#booking-dialog').open) $('#booking-dialog').close();
        $('#contact-form').reset();
        update(data);
        navigate('dashboard', false);
      } else if ($('#page-profile').hidden && !$('#booking-dialog').open) {
        update(data);
      }
    } catch (error) {
      showToast('Could not refresh. Check your connection.', 'error');
    }
  }
  document.addEventListener('visibilitychange', refreshSession);
  setInterval(refreshSession, 60000);
  start();
})();
