/**
 * VEDANTA INTERNATIONAL — MAIN JAVASCRIPT
 * Handles navigation, mobile drawer, modals, filtering, and form interactions.
 */

document.addEventListener('DOMContentLoaded', () => {
  initMobileNav();
  initContactForm();
  initModals();
  initUrlProductPrefill();
  initInteractiveProcess();
});

/* --- Mobile Navigation --- */
function initMobileNav() {
  const toggleBtn = document.querySelector('.mobile-toggle');
  const mainNav = document.querySelector('.main-nav');

  if (toggleBtn && mainNav) {
    toggleBtn.addEventListener('click', () => {
      mainNav.classList.toggle('active');
      const expanded = mainNav.classList.contains('active');
      toggleBtn.setAttribute('aria-expanded', expanded);
    });

    // Close menu when clicking outside
    document.addEventListener('click', (e) => {
      if (!mainNav.contains(e.target) && !toggleBtn.contains(e.target) && mainNav.classList.contains('active')) {
        mainNav.classList.remove('active');
      }
    });

    // Close menu on ESC
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && mainNav.classList.contains('active')) {
        mainNav.classList.remove('active');
      }
    });
  }
}

/* --- URL Param Prefill for Contact Page --- */
function initUrlProductPrefill() {
  const urlParams = new URLSearchParams(window.location.search);
  const prodParam = urlParams.get('product');
  const productInput = document.getElementById('productInquiry');

  if (prodParam && productInput) {
    productInput.value = decodeURIComponent(prodParam);
    // Smooth scroll to form if param present
    const formEl = document.getElementById('inquiryForm');
    if (formEl) {
      setTimeout(() => {
        formEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 200);
    }
  }
}

/* --- Contact Form Handling --- */
function initContactForm() {
  const form = document.getElementById('inquiryForm');
  if (!form) return;

  const alertBox = document.getElementById('formAlert');

  form.addEventListener('submit', (e) => {
    e.preventDefault();

    const name = form.fullName.value.trim();
    const email = form.email.value.trim();
    const company = form.companyName.value.trim();
    const country = form.country.value.trim();
    const product = form.productInquiry.value.trim();
    const message = form.message.value.trim();

    // Validation
    if (!name || !email || !company || !country || !product || !message) {
      showAlert('Please complete all required fields so our trade desk can prepare an accurate quotation.', 'error');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      showAlert('Please enter a valid business email address.', 'error');
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = 'Processing Inquiry...';

    // Simulate reliable dispatch
    setTimeout(() => {
      showAlert(`Thank you, ${name}. Your export inquiry regarding "${product}" has been registered with our international trade desk. Our export specialist will reply to ${email} within 24 business hours with pricing, specifications, and shipping schedules.`, 'success');
      form.reset();
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalText;
    }, 1000);
  });

  function showAlert(msg, type) {
    if (!alertBox) return;
    alertBox.textContent = msg;
    alertBox.className = `form-alert ${type}`;
    alertBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

/* --- Modals for Product Details & Blog Reader --- */
function initModals() {
  const modalOverlay = document.getElementById('detailsModal');
  if (!modalOverlay) return;

  const modalContainer = modalOverlay.querySelector('.modal-content-inner');
  const closeBtn = modalOverlay.querySelector('.modal-close-btn');

  if (closeBtn) {
    closeBtn.addEventListener('click', closeModal);
  }

  modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalOverlay.classList.contains('active')) {
      closeModal();
    }
  });

  function closeModal() {
    modalOverlay.classList.remove('active');
    document.body.style.overflow = '';
  }

  // Window openProductModal helper
  window.openProductModal = function (productId) {
    if (typeof PRODUCTS_DATA === 'undefined') return;
    const prod = PRODUCTS_DATA.find(p => p.id === productId);
    if (!prod) return;

    modalContainer.innerHTML = `
      <div class="modal-grid">
        <div class="modal-img-frame">
          <img src="${prod.image}" alt="${prod.name}" loading="lazy">
        </div>
        <div class="modal-details-col">
          <span class="section-tag" style="margin-bottom:8px;">${prod.category.toUpperCase()} • ${prod.subcategory ? prod.subcategory.toUpperCase() : 'COMMODITY'}</span>
          <h2 style="font-size:26px; margin-bottom:12px; color:var(--color-heading);">${prod.name}</h2>
          <p style="font-size:14px; margin-bottom:16px; color:var(--color-body);">${prod.shortDesc}</p>
          
          <table class="modal-specs-table">
            <tbody>
              <tr><th>Origin</th><td>${prod.origin}</td></tr>
              <tr><th>Purity / Grade</th><td>${prod.purity}</td></tr>
              <tr><th>Moisture Limit</th><td>${prod.moisture}</td></tr>
              <tr><th>Admixture / Mesh</th><td>${prod.admixture}</td></tr>
              <tr><th>Packaging Options</th><td>${prod.packaging}</td></tr>
              <tr><th>Min. Order Qty (MOQ)</th><td>${prod.moq}</td></tr>
              <tr><th>Available Incoterms</th><td>${prod.incoterms}</td></tr>
            </tbody>
          </table>

          <div style="display:flex; gap:12px; margin-top:20px;">
            <a href="contact.html?product=${encodeURIComponent(prod.name)}" class="btn btn-primary" style="flex:1;">Inquire For This Product</a>
            <button onclick="document.getElementById('detailsModal').classList.remove('active'); document.body.style.overflow='';" class="btn btn-secondary">Close</button>
          </div>
        </div>
      </div>
    `;

    modalOverlay.classList.add('active');
    document.body.style.overflow = 'hidden';
  };

  // Window openBlogModal helper
  window.openBlogModal = function (blogId) {
    if (typeof BLOG_DATA === 'undefined') return;
    const blog = BLOG_DATA.find(b => b.id === blogId);
    if (!blog) return;

    modalContainer.innerHTML = `
      <div style="max-width:720px; margin:0 auto;">
        <span class="section-tag" style="margin-bottom:10px;">${blog.category}</span>
        <h2 style="font-size:28px; line-height:1.25; margin-bottom:12px; color:var(--color-heading);">${blog.title}</h2>
        <div style="display:flex; gap:16px; font-size:13px; color:var(--color-primary); font-weight:600; margin-bottom:20px;">
          <span>By ${blog.author}</span>
          <span>•</span>
          <span>${blog.date}</span>
          <span>•</span>
          <span>${blog.readTime}</span>
        </div>
        <div style="border-radius:12px; overflow:hidden; margin-bottom:24px; border:1px solid var(--color-header); max-height:360px;">
          <img src="${blog.image}" alt="${blog.title}" style="width:100%; height:100%; object-fit:cover;">
        </div>
        <div class="blog-full-article-content" style="line-height:1.7; font-size:15px; color:var(--color-body);">
          ${blog.content}
        </div>
        <div style="margin-top:32px; padding-top:20px; border-top:1.5px solid var(--color-header); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
          <a href="contact.html?product=${encodeURIComponent(blog.title)}" class="btn btn-primary btn-sm">Contact Trade Desk on This Topic</a>
          <button onclick="document.getElementById('detailsModal').classList.remove('active'); document.body.style.overflow='';" class="btn btn-secondary btn-sm">Close Article</button>
        </div>
      </div>
    `;

    modalOverlay.classList.add('active');
    document.body.style.overflow = 'hidden';
  };
}

/* --- Interactive Export Process (Home Page) --- */
function initInteractiveProcess() {
  const navButtons = document.querySelectorAll('.process-nav-btn');
  const panels = document.querySelectorAll('.process-panel');
  const prevBtn = document.getElementById('processPrevBtn');
  const nextBtn = document.getElementById('processNextBtn');
  const statusIndicator = document.getElementById('currentStepNum');
  const trackFills = document.querySelectorAll('.process-track-fill');

  if (!navButtons.length || !panels.length) return;

  let currentStep = 1;
  const totalSteps = navButtons.length;

  // Dynamically align the connecting line to the exact center of the icons
  function alignProcessTrack() {
    const tracks = document.querySelectorAll('.process-step-header-track');
    const firstBtn = document.querySelector('.process-nav-btn:first-child');
    const lastBtn = document.querySelector('.process-nav-btn:last-child');
    const timeline = document.querySelector('.process-nav-timeline');
    if (!tracks.length || !firstBtn || !lastBtn || !timeline) return;

    const firstIcon = firstBtn.querySelector('.process-nav-icon');
    const lastIcon = lastBtn.querySelector('.process-nav-icon');
    if (!firstIcon || !lastIcon) return;

    const timelineRect = timeline.getBoundingClientRect();
    const firstRect = firstIcon.getBoundingClientRect();
    const lastRect = lastIcon.getBoundingClientRect();

    if (firstRect.width > 0 && timelineRect.width > 0) {
      const centerY = (firstRect.top + firstRect.height / 2) - timelineRect.top;
      const leftX = (firstRect.left + firstRect.width / 2) - timelineRect.left;
      const rightX = timelineRect.right - (lastRect.left + lastRect.width / 2);

      tracks.forEach(track => {
        track.style.top = `${centerY - 1.5}px`;
        track.style.left = `${leftX}px`;
        track.style.right = `${rightX}px`;
      });
    }
  }

  function goToStep(stepNum) {
    if (stepNum < 1 || stepNum > totalSteps) return;

    currentStep = stepNum;

    // 1. Calculate progress strictly based on CURRENT ACTIVE STEP (Bidirectional: 0% at step 1 to 100% at step 6)
    const progressPercent = ((currentStep - 1) / (totalSteps - 1)) * 100;
    trackFills.forEach(fill => {
      fill.style.width = `${progressPercent}%`;
    });

    // 2. Synchronize completed, active, and upcoming step states with current active step:
    // - Steps < currentStep: Completed State (white circle, blue border, blue icon, blue checkmark badge)
    // - Step === currentStep: Active State (solid blue, white icon, glow)
    // - Steps > currentStep: Upcoming State (white/grey circle, grey border, grey icon, no checkmark)
    navButtons.forEach(btn => {
      const step = parseInt(btn.dataset.step, 10);
      if (step === currentStep) {
        btn.classList.add('active');
        btn.classList.remove('completed');
        btn.setAttribute('aria-selected', 'true');
        btn.setAttribute('tabindex', '0');
        // Scroll tab into view horizontally on mobile
        if (window.innerWidth <= 768) {
          btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
      } else if (step < currentStep) {
        btn.classList.remove('active');
        btn.classList.add('completed');
        btn.setAttribute('aria-selected', 'false');
        btn.setAttribute('tabindex', '-1');
      } else {
        btn.classList.remove('active');
        btn.classList.remove('completed');
        btn.setAttribute('aria-selected', 'false');
        btn.setAttribute('tabindex', '-1');
      }
    });

    // 3. Update panels
    panels.forEach(panel => {
      const step = parseInt(panel.dataset.step, 10);
      if (step === currentStep) {
        panel.classList.add('active');
      } else {
        panel.classList.remove('active');
      }
    });

    // 4. Update status counter
    if (statusIndicator) {
      statusIndicator.textContent = currentStep;
    }

    // 5. Update Prev / Next button states
    if (prevBtn) {
      prevBtn.disabled = currentStep === 1;
    }
    if (nextBtn) {
      nextBtn.disabled = currentStep === totalSteps;
    }
  }

  // Click handlers on step buttons
  navButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const step = parseInt(btn.dataset.step, 10);
      goToStep(step);
    });

    // Keyboard navigation (Left / Right Arrow)
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        const nextStep = currentStep < totalSteps ? currentStep + 1 : 1;
        goToStep(nextStep);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        const prevStep = currentStep > 1 ? currentStep - 1 : totalSteps;
        goToStep(prevStep);
      }
    });
  });

  // Prev / Next button click handlers
  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      if (currentStep > 1) {
        goToStep(currentStep - 1);
      }
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      if (currentStep < totalSteps) {
        goToStep(currentStep + 1);
      }
    });
  }

  // Window resize to maintain perfect centering
  window.addEventListener('resize', alignProcessTrack);

  // Initial setup on load
  goToStep(1);
  setTimeout(alignProcessTrack, 100);
}
