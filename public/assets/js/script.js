/**
 * Kalyan Hospital - Vanilla JavaScript Interactions & Mobile Navigation Engine
 */

function kalyanInitSiteUI() {
    // -------------------------------------------------------------
    // 0. Sync Active Route Highlight in Navbar
    // -------------------------------------------------------------
    try {
        var currPath = window.location.pathname || '/';
        if (currPath !== '/' && !currPath.endsWith('/')) currPath += '/';
        document.querySelectorAll('.site-header .nav-item').forEach(function (li) {
            li.classList.remove('active');
        });
        document.querySelectorAll('.site-header .nav-menu > .nav-item').forEach(function (li) {
            var links = li.querySelectorAll('a[href]');
            for (var i = 0; i < links.length; i++) {
                var href = links[i].getAttribute('href') || '';
                if (!href || href === '#' || href.startsWith('http')) continue;
                var normHref = href !== '/' && !href.endsWith('/') ? href + '/' : href;
                if (normHref === currPath) {
                    li.classList.add('active');
                    break;
                }
            }
        });
    } catch (_) {}

    // -------------------------------------------------------------
    // 1. Mobile Navigation & Off-Canvas Drawer Controller
    // -------------------------------------------------------------
    const mobileToggle = document.getElementById('mobileMenuToggle');
    const mobileClose = document.getElementById('mobileMenuClose');
    const mobileBackdrop = document.getElementById('mobileMenuBackdrop');
    const navContainer = document.getElementById('navMenuContainer');
    const siteHeader = document.querySelector('.site-header');
    const mobileNavHeader = document.querySelector('.site-header .mobile-nav-header');

    function syncMobileNavOffset() {
        var anchor = mobileNavHeader || siteHeader;
        if (!anchor) return;
        var rect = anchor.getBoundingClientRect();
        var topPx = Math.max(54, Math.round(rect.bottom));
        document.documentElement.style.setProperty('--mobile-nav-top', topPx + 'px');
    }

    function openMobileMenu() {
        if (!navContainer) return;
        syncMobileNavOffset();
        if (siteHeader) siteHeader.classList.add('mobile-menu-open');
        navContainer.classList.add('is-open');
        if (mobileToggle) {
            mobileToggle.classList.add('is-active');
            mobileToggle.setAttribute('aria-expanded', 'true');
        }
        if (mobileBackdrop) {
            mobileBackdrop.classList.add('is-visible');
        }
        document.body.classList.add('mobile-nav-lock');
    }

    function closeMobileMenu() {
        if (!navContainer) return;
        if (siteHeader) siteHeader.classList.remove('mobile-menu-open');
        navContainer.classList.remove('is-open');
        if (mobileToggle) {
            mobileToggle.classList.remove('is-active');
            mobileToggle.setAttribute('aria-expanded', 'false');
        }
        if (mobileBackdrop) {
            mobileBackdrop.classList.remove('is-visible');
        }
        document.body.classList.remove('mobile-nav-lock');
    }

    if (mobileToggle && navContainer && !mobileToggle.dataset.kalyanBound) {
        mobileToggle.dataset.kalyanBound = '1';
        mobileToggle.addEventListener('click', function (e) {
            e.stopPropagation();
            if (navContainer.classList.contains('is-open')) {
                closeMobileMenu();
            } else {
                openMobileMenu();
            }
        });
    }

    if (mobileClose && !mobileClose.dataset.kalyanBound) {
        mobileClose.dataset.kalyanBound = '1';
        mobileClose.addEventListener('click', function (e) {
            e.stopPropagation();
            closeMobileMenu();
        });
    }

    if (mobileBackdrop && !mobileBackdrop.dataset.kalyanBound) {
        mobileBackdrop.dataset.kalyanBound = '1';
        mobileBackdrop.addEventListener('click', function () {
            closeMobileMenu();
        });
    }

    if (!document.documentElement.dataset.kalyanDocBound) {
        document.documentElement.dataset.kalyanDocBound = '1';
        // Close when clicking outside menu container
        document.addEventListener('click', function (e) {
            if (navContainer && navContainer.classList.contains('is-open')) {
                if (!navContainer.contains(e.target) && (!mobileToggle || !mobileToggle.contains(e.target))) {
                    closeMobileMenu();
                }
            }
        });

        // Close on Escape Key
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && navContainer && navContainer.classList.contains('is-open')) {
                closeMobileMenu();
                if (mobileToggle) mobileToggle.focus();
            }
        });

        // Auto-close drawer if viewport resized beyond mobile breakpoint (1024px)
        window.addEventListener('resize', function () {
            if (window.innerWidth > 1024 && navContainer && navContainer.classList.contains('is-open')) {
                closeMobileMenu();
            } else if (navContainer && navContainer.classList.contains('is-open')) {
                syncMobileNavOffset();
            }
        });

        window.addEventListener('scroll', function () {
            if (navContainer && navContainer.classList.contains('is-open') && window.innerWidth <= 1024) {
                syncMobileNavOffset();
            }
        }, { passive: true });
    }

    // Desktop nested submenu hover grace period (prevents closing during diagonal cursor move)
    document.querySelectorAll('.site-header .has-nested').forEach(function (item) {
        if (item.dataset.kalyanHoverBound) return;
        item.dataset.kalyanHoverBound = '1';
        var closeTimer = null;
        item.addEventListener('mouseenter', function () {
            if (window.innerWidth <= 1024) return;
            if (closeTimer) {
                clearTimeout(closeTimer);
                closeTimer = null;
            }
            item.classList.add('is-nested-hover');
        });
        item.addEventListener('mouseleave', function () {
            if (window.innerWidth <= 1024) return;
            closeTimer = setTimeout(function () {
                item.classList.remove('is-nested-hover');
            }, 160);
        });
    });

    // -------------------------------------------------------------
    // 2. Mobile Submenu Accordions (Smooth Expand / Collapse)
    // -------------------------------------------------------------
    const hasDropdownItems = document.querySelectorAll('.site-header .has-dropdown');

    hasDropdownItems.forEach(function (item) {
        const toggleBtn = item.querySelector('.mobile-submenu-toggle');
        const linkRow = item.querySelector('.nav-link-row');
        const navLink = item.querySelector('.nav-link');
        const dropdown = item.querySelector('.dropdown-menu');

        function toggleSubmenu(e) {
            if (window.innerWidth <= 1024) {
                // If clicked link has href="#" or toggle button was clicked, prevent default
                if (e.target.closest('.mobile-submenu-toggle') || (navLink && (navLink.getAttribute('href') === '#' || navLink.getAttribute('href') === ''))) {
                    e.preventDefault();
                }

                if (!dropdown) return;
                const isCurrentlyOpen = dropdown.classList.contains('is-submenu-open');

                // Accordion behavior: close other open dropdowns at top level
                document.querySelectorAll('.site-header .dropdown-menu.is-submenu-open').forEach(function (otherDrop) {
                    if (otherDrop !== dropdown) {
                        otherDrop.classList.remove('is-submenu-open');
                        const parent = otherDrop.closest('.has-dropdown');
                        if (parent) {
                            parent.classList.remove('is-active-dropdown');
                            const btn = parent.querySelector('.mobile-submenu-toggle');
                            if (btn) btn.classList.remove('is-active');
                        }
                    }
                });

                if (isCurrentlyOpen) {
                    dropdown.classList.remove('is-submenu-open');
                    item.classList.remove('is-active-dropdown');
                    if (toggleBtn) toggleBtn.classList.remove('is-active');
                } else {
                    dropdown.classList.add('is-submenu-open');
                    item.classList.add('is-active-dropdown');
                    if (toggleBtn) toggleBtn.classList.add('is-active');
                }
            }
        }

        if (toggleBtn && !toggleBtn.dataset.kalyanBound) {
            toggleBtn.dataset.kalyanBound = '1';
            toggleBtn.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                toggleSubmenu(e);
            });
        }

        // On mobile, if user clicks the navLink of a dropdown item with '#' (like Location)
        if (navLink && (navLink.getAttribute('href') === '#' || navLink.getAttribute('href') === '') && !navLink.dataset.kalyanBound) {
            navLink.dataset.kalyanBound = '1';
            navLink.addEventListener('click', function (e) {
                if (window.innerWidth <= 1024) {
                    e.preventDefault();
                    e.stopPropagation();
                    toggleSubmenu(e);
                }
            });
        }
    });

    // Nested dropdown toggle on mobile (e.g., About Us -> About Dr.)
    const nestedToggles = document.querySelectorAll('.nested-toggle');
    nestedToggles.forEach(function (toggle) {
        if (toggle.dataset.kalyanBound) return;
        toggle.dataset.kalyanBound = '1';
        toggle.addEventListener('click', function (e) {
            if (window.innerWidth <= 1024) {
                e.preventDefault();
                e.stopPropagation();
                const parent = toggle.closest('.has-nested');
                if (parent) {
                    const nestedMenu = parent.querySelector('.nested-dropdown-menu');
                    if (nestedMenu) {
                        nestedMenu.classList.toggle('is-submenu-open');
                        toggle.classList.toggle('is-active');
                    }
                }
            }
        });
    });

    // Close mobile menu when a terminal navigation link is clicked
    const menuLinks = document.querySelectorAll('.site-header .dropdown-link, .site-header .nav-item:not(.has-dropdown) .nav-link');
    menuLinks.forEach(function (link) {
        if (link.dataset.kalyanBound) return;
        link.dataset.kalyanBound = '1';
        link.addEventListener('click', function () {
            if (window.innerWidth <= 1024 && !link.classList.contains('nested-toggle')) {
                closeMobileMenu();
            }
        });
    });

    // -------------------------------------------------------------
    // 3. Date Inputs Helper
    // -------------------------------------------------------------
    const dateInputs = document.querySelectorAll('input[type="date"]');
    if (dateInputs.length > 0) {
        const today = new Date().toISOString().split('T')[0];
        dateInputs.forEach(function (input) {
            input.setAttribute('min', today);
        });
    }

    // -------------------------------------------------------------
    // 4. Kalyan Orthopedic FAQs Accordion Interaction
    // -------------------------------------------------------------
    const faqCards = document.querySelectorAll('.kalyan-faq-card');
    if (faqCards.length > 0) {
        faqCards.forEach(function (card) {
            const header = card.querySelector('.kalyan-faq-header');
            const body = card.querySelector('.kalyan-faq-body');

            if (header && body && !header.dataset.kalyanFaqBound) {
                header.dataset.kalyanFaqBound = '1';
                if (card.classList.contains('active')) {
                    body.style.display = 'block';
                    header.setAttribute('aria-expanded', 'true');
                } else {
                    body.style.display = 'none';
                    header.setAttribute('aria-expanded', 'false');
                }

                header.addEventListener('click', function (e) {
                    e.preventDefault();
                    const isOpen = card.classList.contains('active');

                    if (isOpen) {
                        card.classList.remove('active');
                        header.setAttribute('aria-expanded', 'false');
                        if (window.jQuery) {
                            $(body).slideUp(240);
                        } else {
                            body.style.display = 'none';
                        }
                    } else {
                        card.classList.add('active');
                        header.setAttribute('aria-expanded', 'true');
                        if (window.jQuery) {
                            $(body).slideDown(260);
                        } else {
                            body.style.display = 'block';
                        }
                    }
                });
            }
        });
    }

    // -------------------------------------------------------------
    // Responsive Auto-Enhancer for "How Can You Reach Out to Us?" Section
    // -------------------------------------------------------------
    try {
        document.querySelectorAll('section').forEach(function(sec) {
            if (sec.innerHTML.includes('How Can You Reach Out to Us?') || sec.innerHTML.includes('Get in Touch')) {
                sec.classList.add('kalyan-reachout-section');
                var grid = sec.querySelector('div[style*="grid"]');
                if (grid) {
                    grid.classList.add('kalyan-reachout-grid');
                    var children = grid.children;
                    if (children.length >= 2) {
                        children[0].classList.add('kalyan-reachout-left');
                        children[1].classList.add('kalyan-reachout-right');
                    }
                }
            }
        });
    } catch (_) {}
}

window.kalyanInitSiteUI = kalyanInitSiteUI;

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', kalyanInitSiteUI);
} else {
    kalyanInitSiteUI();
}