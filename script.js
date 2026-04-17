document.addEventListener('DOMContentLoaded', () => {
    // --- State ---
    let meetings = JSON.parse(localStorage.getItem('meetmind_meetings')) || [];
    let currentApiKey = localStorage.getItem('meetmind_or_key') || '';
    let currentDetailMeeting = null;

    // --- DOM Elements ---
    // Views
    const dashboardView = document.getElementById('dashboard-view');
    const newMeetingView = document.getElementById('new-meeting-view');
    const meetingsListView = document.getElementById('meetings-list-view');
    const meetingDetailView = document.getElementById('meeting-detail-view');
    const pageTitle = document.getElementById('page-title');

    // Nav & Buttons
    const navItems = document.querySelectorAll('.nav-item');
    const btnNewMeeting = document.getElementById('btn-new-meeting');

    // Modal
    const settingsBtn = document.getElementById('settings-btn');
    const settingsModal = document.getElementById('settings-modal');
    const closeModal = document.getElementById('close-modal');
    const apiKeyInput = document.getElementById('api-key');
    const saveSettingsBtn = document.getElementById('save-settings-btn');

    // New Meeting Form
    const inputTitle = document.getElementById('meeting-title');
    const inputDate = document.getElementById('meeting-date');
    const inputDuration = document.getElementById('meeting-duration');
    const inputTranscript = document.getElementById('meeting-transcript');
    const btnGenerateSummary = document.getElementById('btn-generate-summary');

    // --- Tabs & Web Speech API DOM ---
    const tabBtnLive = document.getElementById('tab-btn-live');
    const tabBtnPaste = document.getElementById('tab-btn-paste');
    const tabBtnUpload = document.getElementById('tab-btn-upload');
    const tabBtnLink = document.getElementById('tab-btn-link');
    const tabLiveRecord = document.getElementById('tab-live-record');
    const tabPasteTranscript = document.getElementById('tab-paste-transcript');
    const tabUploadFile = document.getElementById('tab-upload-file');
    const tabMeetingLink = document.getElementById('tab-meeting-link');

    // Live Record Elements
    const micBtn = document.getElementById('mic-btn');
    const liveRecordUi = document.getElementById('live-record-ui');
    const recordStatus = document.getElementById('record-status');
    const recordTimer = document.getElementById('record-timer');
    const waveform = document.getElementById('waveform');
    const transcriptFinalSpan = document.getElementById('transcript-final');
    const transcriptInterimSpan = document.getElementById('transcript-interim');
    const transcriptCursor = document.getElementById('transcript-cursor');
    const btnClearTranscript = document.getElementById('btn-clear-transcript');
    const speechWarning = document.getElementById('speech-warning');

    let activeTab = 'live-record';

    function setTranscriptTab(tabName) {
        activeTab = tabName;
        if (tabName !== 'live-record' && isRecording) {
            stopRecording();
        }

        [tabBtnLive, tabBtnPaste, tabBtnUpload, tabBtnLink].forEach(btn => btn && btn.classList.remove('active'));
        [tabLiveRecord, tabPasteTranscript, tabUploadFile, tabMeetingLink].forEach(tab => {
            if (tab) {
                tab.classList.remove('active');
                tab.classList.add('hidden');
            }
        });

        if (tabName === 'live-record') {
            if (tabBtnLive) tabBtnLive.classList.add('active');
            if (tabLiveRecord) { tabLiveRecord.classList.add('active'); tabLiveRecord.classList.remove('hidden'); }
        } else if (tabName === 'upload-file') {
            if (tabBtnUpload) tabBtnUpload.classList.add('active');
            if (tabUploadFile) { tabUploadFile.classList.add('active'); tabUploadFile.classList.remove('hidden'); }
        } else if (tabName === 'meeting-link') {
            if (tabBtnLink) tabBtnLink.classList.add('active');
            if (tabMeetingLink) { tabMeetingLink.classList.add('active'); tabMeetingLink.classList.remove('hidden'); }
        } else {
            if (tabBtnPaste) tabBtnPaste.classList.add('active');
            if (tabPasteTranscript) { tabPasteTranscript.classList.add('active'); tabPasteTranscript.classList.remove('hidden'); }
        }
    }

    if (tabBtnLive) tabBtnLive.addEventListener('click', (e) => { e.preventDefault(); setTranscriptTab('live-record'); });
    if (tabBtnPaste) tabBtnPaste.addEventListener('click', (e) => { e.preventDefault(); setTranscriptTab('paste-transcript'); });
    if (tabBtnUpload) tabBtnUpload.addEventListener('click', (e) => { e.preventDefault(); setTranscriptTab('upload-file'); });
    if (tabBtnLink) tabBtnLink.addEventListener('click', (e) => { e.preventDefault(); setTranscriptTab('meeting-link'); });

    // --- Web Speech API Logic ---
    let recordingTimerInterval;
    let recordingSeconds = 0;
    let isRecording = false;
    let recognition = null;
    let finalTranscriptText = '';

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
        recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onstart = () => {
            isRecording = true;
            if (liveRecordUi) liveRecordUi.classList.add('recording');
            if (recordStatus) recordStatus.textContent = 'Recording... speak now';
            if (waveform) waveform.classList.remove('hidden');
            if (transcriptCursor) transcriptCursor.classList.remove('hidden');

            clearInterval(recordingTimerInterval);
            recordingTimerInterval = setInterval(() => {
                recordingSeconds++;
                const m = Math.floor(recordingSeconds / 60).toString().padStart(2, '0');
                const s = (recordingSeconds % 60).toString().padStart(2, '0');
                if (recordTimer) recordTimer.textContent = `${m}:${s}`;
            }, 1000);
        };

        recognition.onresult = (event) => {
            let interimText = '';
            for (let i = event.resultIndex; i < event.results.length; i++) {
                if (event.results[i].isFinal) {
                    finalTranscriptText += event.results[i][0].transcript + ' ';
                } else {
                    interimText += event.results[i][0].transcript;
                }
            }
            if (transcriptFinalSpan) transcriptFinalSpan.textContent = finalTranscriptText;
            if (transcriptInterimSpan) transcriptInterimSpan.textContent = interimText;
        };

        recognition.onerror = (event) => {
            console.error('Speech recognition error', event.error);
            stopRecording();
            showApiError("Microphone access denied or not supported. Please use Chrome or Edge.");
        };

        recognition.onend = () => {
            if (isRecording) {
                try { recognition.start(); } catch (e) { stopRecording(); }
            } else {
                stopRecording();
            }
        };

    } else {
        if (speechWarning) speechWarning.classList.remove('hidden');
        if (micBtn) micBtn.disabled = true;
    }

    function startRecording() {
        if (!recognition) return;
        finalTranscriptText = '';
        if (transcriptFinalSpan) transcriptFinalSpan.textContent = '';
        if (transcriptInterimSpan) transcriptInterimSpan.textContent = '';
        recordingSeconds = 0;
        if (recordTimer) recordTimer.textContent = '00:00';
        try {
            recognition.start();
        } catch (e) {
            console.error('Recog start error:', e);
        }
    }

    function stopRecording() {
        isRecording = false;
        if (liveRecordUi) liveRecordUi.classList.remove('recording');
        if (recordStatus) recordStatus.textContent = 'Recording stopped';
        if (waveform) waveform.classList.add('hidden');
        if (transcriptCursor) transcriptCursor.classList.add('hidden');
        clearInterval(recordingTimerInterval);
        if (recognition) {
            try { recognition.stop(); } catch (e) { }
        }
    }

    if (micBtn) {
        micBtn.addEventListener('click', (e) => {
            e.preventDefault();
            if (isRecording) stopRecording();
            else startRecording();
        });
    }

    if (btnClearTranscript) {
        btnClearTranscript.addEventListener('click', (e) => {
            e.preventDefault();
            finalTranscriptText = '';
            if (transcriptFinalSpan) transcriptFinalSpan.textContent = '';
            if (transcriptInterimSpan) transcriptInterimSpan.textContent = '';
            recordingSeconds = 0;
            if (recordTimer) recordTimer.textContent = '00:00';
            if (isRecording) stopRecording();
            if (recordStatus) recordStatus.textContent = "Click to start recording";
        });
    }

    // AI Panel
    const aiPlaceholder = document.getElementById('ai-placeholder');
    const aiLoading = document.getElementById('ai-loading');
    const aiResults = document.getElementById('ai-results');

    const resultTldr = document.getElementById('result-tldr');
    const resultKeypoints = document.getElementById('result-keypoints');
    const resultDecisions = document.getElementById('result-decisions');
    const resultActions = document.getElementById('result-actions');
    const sentimentBadge = document.getElementById('sentiment-badge');
    const btnSaveMeeting = document.getElementById('btn-save-meeting');

    // Dashboard
    const statsTotal = document.querySelector('.stats-grid .stat-card:nth-child(1) .stat-value');
    const statsHours = document.querySelector('.stats-grid .stat-card:nth-child(2) .stat-value');
    const statsSummaries = document.querySelector('.stats-grid .stat-card:nth-child(3) .stat-value');
    const dashboardEmptyState = document.querySelector('#dashboard-view .empty-state');
    const meetingsTable = document.querySelector('.meetings-table');
    const meetingsTbody = meetingsTable ? meetingsTable.querySelector('tbody') : null;

    // Meetings List DOM
    const searchMeetingsInput = document.getElementById('search-meetings');
    const sortMeetingsSelect = document.getElementById('sort-meetings');
    const meetingsGrid = document.getElementById('meetings-grid');
    const meetingsListEmpty = document.getElementById('meetings-list-empty');

    // Meeting Detail DOM
    const detailBreadcrumbName = document.querySelector('#detail-breadcrumb span');
    const detailTitle = document.getElementById('detail-title');
    const detailDateSpan = document.querySelector('#detail-date .val');
    const detailDurationSpan = document.querySelector('#detail-duration .val');
    const detailSentiment = document.getElementById('detail-sentiment');

    const detailTldr = document.getElementById('detail-tldr');
    const detailKeypoints = document.getElementById('detail-keypoints');
    const detailDecisions = document.getElementById('detail-decisions');

    const kanbanTodo = document.getElementById('kanban-todo');
    const countTodo = document.getElementById('count-todo');
    const kanbanInprogress = document.getElementById('kanban-inprogress');
    const kanbanDone = document.getElementById('kanban-done');
    const btnExportSummary = document.getElementById('btn-export-summary');
    // --- Upload File Logic ---
    const uploadDropzone = document.getElementById('upload-dropzone');
    const uploadFileInput = document.getElementById('upload-file-input');
    const uploadBrowseLink = document.getElementById('upload-browse-link');
    const uploadPreview = document.getElementById('upload-preview');
    const previewFilename = document.getElementById('preview-filename');
    const previewFilesize = document.getElementById('preview-filesize');
    const btnRemoveFile = document.getElementById('btn-remove-file');
    const uploadErrorMsg = document.getElementById('upload-error-msg');

    const standardLoader = document.getElementById('standard-loader');
    const multiStepLoader = document.getElementById('multi-step-loader');
    const stepUpload = document.getElementById('step-upload');
    const stepAnalyze = document.getElementById('step-analyze');
    const stepGenerate = document.getElementById('step-generate');
    const iconStepUpload = document.getElementById('icon-step-upload');
    const iconStepAnalyze = document.getElementById('icon-step-analyze');
    const iconStepGenerate = document.getElementById('icon-step-generate');

    let currentUploadFile = null;

    if (uploadBrowseLink) uploadBrowseLink.addEventListener('click', (e) => { e.preventDefault(); uploadFileInput.click(); });

    if (uploadDropzone) {
        uploadDropzone.addEventListener('dragover', (e) => { e.preventDefault(); uploadDropzone.classList.add('drag-active'); });
        uploadDropzone.addEventListener('dragleave', (e) => { e.preventDefault(); uploadDropzone.classList.remove('drag-active'); });
        uploadDropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            uploadDropzone.classList.remove('drag-active');
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) handleFileUpload(e.dataTransfer.files[0]);
        });
    }

    if (uploadFileInput) {
        uploadFileInput.addEventListener('change', (e) => {
            if (e.target.files && e.target.files.length > 0) handleFileUpload(e.target.files[0]);
        });
    }

    function handleFileUpload(file) {
        if (uploadErrorMsg) uploadErrorMsg.classList.add('hidden');

        const validTypes = ['audio/', 'video/', '.mp4', '.mp3', '.wav', '.m4a', '.webm'];
        const isSupported = file.type.startsWith('audio/') || file.type.startsWith('video/') || validTypes.some(ext => file.name.toLowerCase().endsWith(ext));

        if (!isSupported) {
            if (uploadErrorMsg) { uploadErrorMsg.textContent = "Unsupported format. Please upload MP4, MP3, WAV, M4A, or WebM."; uploadErrorMsg.classList.remove('hidden'); }
            return;
        }

        if (file.size > 20971520) {
            if (uploadErrorMsg) { uploadErrorMsg.textContent = "File too large. Please use a file under 20MB."; uploadErrorMsg.classList.remove('hidden'); }
            return;
        }

        currentUploadFile = file;
        const mb = (file.size / (1024 * 1024)).toFixed(1);
        if (previewFilename) previewFilename.textContent = file.name;
        if (previewFilesize) previewFilesize.textContent = mb + " MB";

        if (uploadDropzone) uploadDropzone.classList.add('hidden');
        if (uploadPreview) uploadPreview.classList.remove('hidden');
    }

    if (btnRemoveFile) {
        btnRemoveFile.addEventListener('click', (e) => {
            e.preventDefault();
            currentUploadFile = null;
            if (uploadFileInput) uploadFileInput.value = '';
            if (uploadPreview) uploadPreview.classList.add('hidden');
            if (uploadDropzone) uploadDropzone.classList.remove('hidden');
            if (uploadErrorMsg) uploadErrorMsg.classList.add('hidden');
        });
    }

    // --- MeetBot Link Logic ---
    const botUrlInput = document.getElementById('bot-url-input');
    const botPlatformBadge = document.getElementById('bot-platform-badge');
    const botUrlError = document.getElementById('bot-url-error');
    const btnSendBot = document.getElementById('btn-send-bot');
    const linkStep1 = document.getElementById('link-step-1');
    const linkStepPlaceholder = document.getElementById('link-step-placeholder');

    const botJoiningScreen = document.getElementById('bot-joining-screen');
    const botActiveScreen = document.getElementById('bot-active-screen');
    const botSubtitlePlatform = document.getElementById('bot-subtitle-platform');

    const botStatus1 = document.getElementById('bot-status-1');
    const botStatus2 = document.getElementById('bot-status-2');
    const botStatus3 = document.getElementById('bot-status-3');

    const botActiveLinkDisplay = document.getElementById('bot-active-link-display');
    const botTranscript = document.getElementById('bot-transcript');
    const btnBotGenerateSummary = document.getElementById('btn-bot-generate-summary');
    const btnEndBotSession = document.getElementById('btn-end-botSession');

    let botStep = 1;
    let botPlatformName = 'Unknown Platform';
    let botTimerAuth = null;
    let botTimerJoin = null;
    let botTimerListen = null;

    if (botUrlInput) {
        botUrlInput.addEventListener('input', () => {
            const val = botUrlInput.value.trim().toLowerCase();
            if (val.includes('meet.google.com')) {
                botPlatformBadge.textContent = 'Google Meet';
                botPlatformBadge.className = 'platform-badge meet';
                botPlatformName = 'Google Meet';
            } else if (val.includes('zoom.us') || val.includes('zoom.com')) {
                botPlatformBadge.textContent = 'Zoom';
                botPlatformBadge.className = 'platform-badge zoom';
                botPlatformName = 'Zoom';
            } else {
                botPlatformBadge.className = 'platform-badge hidden';
                botPlatformName = 'Unknown Platform';
            }
        });
    }

    function resetBotFlow() {
        botStep = 1;
        botPlatformName = 'Unknown Platform';
        if (botUrlInput) botUrlInput.value = '';
        if (botPlatformBadge) botPlatformBadge.className = 'platform-badge hidden';
        if (botUrlError) botUrlError.classList.add('hidden');

        clearTimeout(botTimerAuth);
        clearTimeout(botTimerJoin);
        clearTimeout(botTimerListen);

        if (linkStep1) linkStep1.classList.remove('hidden');
        if (linkStepPlaceholder) linkStepPlaceholder.classList.add('hidden');

        if (botJoiningScreen) botJoiningScreen.classList.add('hidden');
        if (botActiveScreen) botActiveScreen.classList.add('hidden');
        const aiPlaceholder = document.getElementById('ai-placeholder');
        if (aiPlaceholder) aiPlaceholder.classList.remove('hidden');

        if (botStatus1) {
            botStatus2.classList.add('hidden');
            botStatus3.classList.add('hidden');
            const ico = botStatus1.querySelector('.status-icon');
            if (ico) ico.innerHTML = '<span class="material-symbols-rounded" style="font-size:18px;">hourglass_empty</span>';
            botStatus1.classList.remove('completed');
        }

        if (botTranscript) botTranscript.value = '';
    }

    if (btnEndBotSession) {
        btnEndBotSession.addEventListener('click', (e) => {
            e.preventDefault();
            resetBotFlow();
        });
    }

    if (btnSendBot) {
        btnSendBot.addEventListener('click', (e) => {
            e.preventDefault();
            const val = botUrlInput.value.trim();
            botUrlError.classList.add('hidden');

            if (!val || !val.includes('http')) {
                botUrlError.classList.remove('hidden');
                botUrlInput.classList.remove('shake');
                void botUrlInput.offsetWidth;
                botUrlInput.classList.add('shake');
                setTimeout(() => botUrlInput.classList.remove('shake'), 400);
                return;
            }

            botStep = 2;
            linkStep1.classList.add('hidden');
            linkStepPlaceholder.classList.remove('hidden');

            const aiPlaceholder = document.getElementById('ai-placeholder');
            const aiResults = document.getElementById('ai-results');
            if (aiPlaceholder) aiPlaceholder.classList.add('hidden');
            if (aiResults) aiResults.classList.add('hidden');

            botSubtitlePlatform.textContent = `Connecting to ${botPlatformName}`;
            botJoiningScreen.classList.remove('hidden');

            // Initial auth stat
            const ico = botStatus1.querySelector('.status-icon');
            if (ico) ico.innerHTML = '<span class="material-symbols-rounded" style="font-size:18px;">hourglass_empty</span>';
            botStatus1.classList.remove('completed');
            botStatus2.classList.add('hidden');
            botStatus3.classList.add('hidden');

            botTimerAuth = setTimeout(() => {
                botStatus1.querySelector('.status-icon').innerHTML = '<span class="material-symbols-rounded" style="font-size:18px;">check_circle</span>';
                botStatus1.classList.add('completed');
                botStatus2.classList.remove('hidden');
            }, 1500);

            botTimerJoin = setTimeout(() => {
                botStatus2.querySelector('.status-icon').innerHTML = '<span class="material-symbols-rounded" style="font-size:18px;">check_circle</span>';
                botStatus2.classList.add('completed');
                botStatus3.classList.remove('hidden');
            }, 3000);

            botTimerListen = setTimeout(() => {
                botStep = 3;
                botJoiningScreen.classList.add('hidden');
                botActiveScreen.classList.remove('hidden');
                botActiveLinkDisplay.textContent = val;
            }, 4500);
        });
    }

    if (btnBotGenerateSummary) {
        btnBotGenerateSummary.addEventListener('click', (e) => {
            e.preventDefault();
            btnGenerateSummary.click();
        });
    }

    function readFileAsBase64(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                const b64 = reader.result.split(',')[1];
                resolve(b64);
            };
            reader.onerror = error => reject(error);
            reader.readAsDataURL(file);
        });
    }

    function resetMultiStepProgress() {
        if (!stepUpload) return;
        stepUpload.className = 'progress-step';
        if (iconStepUpload) { iconStepUpload.className = 'material-symbols-rounded step-icon'; iconStepUpload.textContent = 'more_horiz'; }
        stepAnalyze.className = 'progress-step';
        if (iconStepAnalyze) { iconStepAnalyze.className = 'material-symbols-rounded step-icon'; iconStepAnalyze.textContent = 'more_horiz'; }
        stepGenerate.className = 'progress-step';
        if (iconStepGenerate) { iconStepGenerate.className = 'material-symbols-rounded step-icon'; iconStepGenerate.textContent = 'more_horiz'; }
    }

    function updateMultiStep(stepName, state) {
        let el, icon;
        if (stepName === 'upload') { el = stepUpload; icon = iconStepUpload; }
        else if (stepName === 'analyze') { el = stepAnalyze; icon = iconStepAnalyze; }
        else if (stepName === 'generate') { el = stepGenerate; icon = iconStepGenerate; }

        if (!el || !icon) return;

        if (state === 'active') {
            el.className = 'progress-step active';
            icon.className = 'material-symbols-rounded icon-spin step-icon';
            icon.textContent = 'sync';
        } else if (state === 'completed') {
            el.className = 'progress-step completed';
            icon.className = 'material-symbols-rounded step-icon';
            icon.textContent = 'check_circle';
        }
    }
    // API Banner DOM
    const apiErrorBanner = document.getElementById('api-error-banner');
    const apiErrorMsg = document.getElementById('api-error-msg');
    const apiErrorClose = document.getElementById('api-error-close');

    if (apiErrorClose) {
        apiErrorClose.addEventListener('click', () => {
            apiErrorBanner.classList.add('hidden');
        });
    }

    function showApiError(msg) {
        if (!apiErrorMsg || !apiErrorBanner) return;
        apiErrorMsg.textContent = "OpenRouter API error: " + msg;
        apiErrorBanner.classList.remove('hidden');
    }

    // Mobile specific
    const mobileNavBtns = document.querySelectorAll('.mobile-nav-btn');
    const topBar = document.querySelector('.top-bar');

    // --- Utility ---
    function deriveTag(title, tldr = '') {
        const text = (title + ' ' + tldr).toLowerCase();
        if (text.includes('product') || text.includes('roadmap') || text.includes('feature')) return 'Product';
        if (text.includes('finance') || text.includes('budget') || text.includes('q1') || text.includes('q2')) return 'Finance';
        if (text.includes('market') || text.includes('sales') || text.includes('campaign')) return 'Marketing';
        if (text.includes('sync') || text.includes('standup') || text.includes('team')) return 'Team Sync';
        return 'General';
    }

    function animateValue(obj, start, end, duration) {
        let startTimestamp = null;
        let isHours = obj.textContent.includes('h');
        const step = (timestamp) => {
            if (!startTimestamp) startTimestamp = timestamp;
            const progress = Math.min((timestamp - startTimestamp) / duration, 1);
            const current = progress * (end - start) + start;
            if (isHours) {
                obj.textContent = current.toFixed(1) + 'h';
            } else {
                obj.textContent = Math.floor(current);
            }
            if (progress < 1) {
                window.requestAnimationFrame(step);
            } else {
                if (isHours) obj.textContent = end.toFixed(1) + 'h';
                else obj.textContent = end;
            }
        };
        window.requestAnimationFrame(step);
    }

    // --- View Navigation ---
    const chatView = document.getElementById('chat-view');

    function switchView(viewName) {
        navItems.forEach(nav => nav.classList.remove('active'));
        mobileNavBtns.forEach(btn => btn.classList.remove('active'));

        const views = [dashboardView, newMeetingView, meetingsListView, meetingDetailView, chatView];
        views.forEach(v => {
            v.classList.add('hidden');
            v.classList.remove('page-transition');
        });

        if (apiErrorBanner) apiErrorBanner.classList.add('hidden');

        let targetView = null;

        if (viewName === 'dashboard') {
            targetView = dashboardView;
            pageTitle.textContent = 'Dashboard';
            btnNewMeeting.classList.remove('hidden');
            navItems[0].classList.add('active');
            const mBtn = document.getElementById('mob-nav-dashboard');
            if (mBtn) mBtn.classList.add('active');
            renderDashboard();
        } else if (viewName === 'meetings-list') {
            targetView = meetingsListView;
            pageTitle.textContent = 'Meetings';
            btnNewMeeting.classList.remove('hidden');
            navItems[1].classList.add('active');
            const mBtn = document.getElementById('mob-nav-meetings');
            if (mBtn) mBtn.classList.add('active');
            renderMeetingsList();
        } else if (viewName === 'new-meeting') {
            targetView = newMeetingView;
            pageTitle.textContent = 'New Meeting';
            btnNewMeeting.classList.add('hidden');
            navItems[2].classList.add('active');
            const mBtn = document.getElementById('mob-nav-new');
            if (mBtn) mBtn.classList.add('active');
            resetNewMeetingForm();
        } else if (viewName === 'meeting-detail') {
            targetView = meetingDetailView;
            pageTitle.textContent = 'Meeting Detail';
            btnNewMeeting.classList.remove('hidden');
            navItems[1].classList.add('active');
            const mBtn = document.getElementById('mob-nav-meetings');
            if (mBtn) mBtn.classList.add('active');
        } else if (viewName === 'chat') {
            targetView = chatView;
            pageTitle.textContent = 'Chat';
            btnNewMeeting.classList.add('hidden');
            navItems[3].classList.add('active');
            const mBtn = document.getElementById('mob-nav-chat');
            if (mBtn) mBtn.classList.add('active');
            renderChatMeetingsList();
        }

        if (targetView) {
            targetView.classList.remove('hidden');
            // Force reflow
            void targetView.offsetWidth;
            targetView.classList.add('page-transition');
        }
    }

    navItems.forEach((item, index) => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            if (index === 0) switchView('dashboard');
            if (index === 1) switchView('meetings-list');
            if (index === 2) switchView('new-meeting');
            if (index === 3) switchView('chat');
        });
    });

    mobileNavBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            switchView(btn.dataset.view);
        });
    });

    btnNewMeeting.addEventListener('click', () => switchView('new-meeting'));

    if (topBar) {
        topBar.addEventListener('click', (e) => {
            // Check if clicking near right edge pseudo-element on mobile
            if (window.innerWidth <= 768 && e.clientX > window.innerWidth - 60) {
                openSettings();
            }
        });
    }

    // --- Settings Modal ---
    function openSettings() {
        apiKeyInput.value = currentApiKey;
        settingsModal.classList.remove('hidden');
    }

    function closeSettings() {
        settingsModal.classList.add('hidden');
    }

    settingsBtn.addEventListener('click', openSettings);
    closeModal.addEventListener('click', closeSettings);
    settingsModal.addEventListener('click', (e) => {
        if (e.target === settingsModal) closeSettings();
    });

    saveSettingsBtn.addEventListener('click', () => {
        const val = apiKeyInput.value.trim();
        if (val) {
            currentApiKey = val;
            localStorage.setItem('meetmind_or_key', val);
            closeSettings();
        } else {
            alert('Please enter a valid API key.');
        }
    });

    // --- Summary Generation ---
    btnGenerateSummary.addEventListener('click', async () => {
        let transcript = '';
        if (activeTab === 'live-record') {
            transcript = (transcriptFinalSpan.textContent + ' ' + transcriptInterimSpan.textContent).trim();
        } else if (activeTab === 'paste-transcript') {
            transcript = inputTranscript.value.trim();
        } else if (activeTab === 'meeting-link') {
            transcript = document.getElementById('bot-transcript').value.trim();
        }
        // 🚨 LIMIT TRANSCRIPT SIZE (CRITICAL FIX)
        transcript = trimTranscript(transcript);

        // 🚨 PREVENT EMPTY INPUT
        if (!transcript || transcript.length < 20) {
            showApiError("Transcript too short or empty.");
            return;
        }

        const title = inputTitle.value.trim();

        if (!currentApiKey) {
            alert("Please set your OpenRouter API Key in the settings (gear icon) first.");
            openSettings();
            return;
        }

        if (activeTab === 'upload-file' && !currentUploadFile) {
            alert("Please select a file to upload.");
            return;
        } else if (activeTab !== 'upload-file' && !transcript) {
            alert("Please provide a transcript to analyze.");
            return;
        }

        if (botActiveScreen) botActiveScreen.classList.add('hidden');
        if (botJoiningScreen) botJoiningScreen.classList.add('hidden');

        aiPlaceholder.classList.add('hidden');
        aiResults.classList.add('hidden');
        aiLoading.classList.remove('hidden');
        btnGenerateSummary.disabled = true;
        if (apiErrorBanner) apiErrorBanner.classList.add('hidden');

        if (activeTab === 'upload-file') {
            if (standardLoader) standardLoader.classList.add('hidden');
            if (multiStepLoader) multiStepLoader.classList.remove('hidden');
            resetMultiStepProgress();
            updateMultiStep('upload', 'active');
        } else {
            if (multiStepLoader) multiStepLoader.classList.add('hidden');
            if (standardLoader) standardLoader.classList.remove('hidden');
        }

        const genIcon = document.getElementById('generate-btn-icon');
        const genLbl = document.getElementById('generate-btn-label');
        if (genIcon) genIcon.classList.add('icon-spin');
        if (genLbl) genLbl.textContent = 'Processing...';

        const summaryLanguageEl = document.getElementById('summary-language');
        const selectedLang = summaryLanguageEl ? summaryLanguageEl.value : 'English';
        const selectedLangText = summaryLanguageEl ? summaryLanguageEl.options[summaryLanguageEl.selectedIndex].text : 'English';

        let promptTemplate = `
You are an expert meeting analyst.

Return STRICT JSON only. Do NOT include any text outside JSON.
DO NOT truncate the JSON. Ensure the response is COMPLETE and properly closed.

Format:
{
  "tldr": "...",
  "keyPoints": ["...", "..."],
  "decisions": ["...", "..."],
  "actionItems": [
    { "task": "...", "owner": "...", "deadline": "..." }
  ],
  "sentiment": {
    "overall": "...",
    "score": 1-10,
    "emoji": "..."
  }
}

Analyze this transcript:
`;

        if (selectedLang !== 'English') {
            promptTemplate += ` IMPORTANT: Generate the ENTIRE summary — all fields including tldr, keyPoints, decisions, actionItems, and sentiment.overall — in ${selectedLangText}. Keep JSON keys in English but all values must be in ${selectedLangText}.`;
        }

        try {
            let apiPayload;

            if (activeTab === 'upload-file') {

                if (currentUploadFile.size > 5 * 1024 * 1024) {
                    showApiError("File too large. Please upload smaller file.");
                    return;
                }
                updateMultiStep('upload', 'active');
                const base64data = await readFileAsBase64(currentUploadFile);
                updateMultiStep('upload', 'completed');
                updateMultiStep('analyze', 'active');

                apiPayload = {
                    model: "google/gemini-2.0-flash-001",
                    messages: [{
                        role: "user",
                        content: [
                            { type: "text", text: promptTemplate },
                            { type: "image_url", image_url: { url: "data:" + currentUploadFile.type + ";base64," + base64data } }
                        ]
                    }],
                    max_tokens: 800, // ✅ ADD THIS LINE
                    response_format: { type: "json_object" }
                };

                updateMultiStep('analyze', 'completed');
                updateMultiStep('generate', 'active');

            } else {
                let userPromptText = promptTemplate.replace("You are an expert meeting analyst. ", "");
                apiPayload = {
                    model: "google/gemini-2.0-flash-001",
                    messages: [
                        { role: "system", content: "You are an expert meeting analyst." },
                        { role: "user", content: userPromptText + "\n\nTRANSCRIPT:\n" + transcript }
                    ],
                    max_tokens: 800, // ✅ THIS WAS MISSING
                    response_format: { type: "json_object" }
                };
            }

            const response = await fetch(`https://openrouter.ai/api/v1/chat/completions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer ' + currentApiKey,
                    'HTTP-Referer': 'https://meetmind.app',
                    'X-Title': 'MeetMind'
                },
                body: JSON.stringify(apiPayload)
            });

            if (!response.ok) {
                const err = await response.text();
                throw new Error("API Error: " + response.status + " " + err);
            }

            const data = await response.json();
            let jsonText = data.choices[0].message.content;

            // Remove markdown blocks
            jsonText = jsonText.replace(/```json/g, '').replace(/```/g, '').trim();

            // Try to extract ONLY JSON part
            const firstBrace = jsonText.indexOf('{');
            const lastBrace = jsonText.lastIndexOf('}');

            if (firstBrace !== -1 && lastBrace !== -1) {
                jsonText = jsonText.substring(firstBrace, lastBrace + 1);
            }

            let summaryData;

            try {
                // Basic structural fix attempt
                if (!jsonText.trim().endsWith('}')) {
                    console.warn("JSON incomplete, attempting auto-fix...");
                    jsonText += ']}'; // close array + object
                }

                summaryData = JSON.parse(jsonText);

            } catch (e) {
                console.error("Still invalid JSON:", jsonText);
                showApiError("AI response incomplete. Try again.");
                return;
            }
            summaryData.language = selectedLang;
            summaryData.languageText = selectedLangText;

            renderSummary(summaryData);
            btnSaveMeeting.dataset.pendingSummary = JSON.stringify(summaryData);

        } catch (error) {
            console.error("Failed to generate summary:", error);
            showApiError(error.message);
            aiLoading.classList.add('hidden');
            aiPlaceholder.classList.remove('hidden');
        } finally {
            if (activeTab === 'upload-file') updateMultiStep('generate', 'completed');
            btnGenerateSummary.disabled = false;
            const genIcon = document.getElementById('generate-btn-icon');
            const genLbl = document.getElementById('generate-btn-label');
            if (genIcon) genIcon.classList.remove('icon-spin');
            if (genLbl) genLbl.textContent = 'Generate Summary';
        }
    });

    const btnRegenLang = document.getElementById('btn-regen-lang');
    if (btnRegenLang) {
        btnRegenLang.addEventListener('click', () => {
            const sumLang = document.getElementById('summary-language');
            if (sumLang) {
                sumLang.scrollIntoView({ behavior: 'smooth', block: 'center' });
                sumLang.classList.remove('glow-pulse');
                void sumLang.offsetWidth;
                sumLang.classList.add('glow-pulse');
            }
        });
    }

    function renderSummary(data) {
        aiLoading.classList.add('hidden');
        aiResults.classList.remove('hidden');

        const langBadge = document.getElementById('ai-lang-badge-container');
        const langText = document.getElementById('ai-lang-text');

        if (data.language && data.language !== 'English') {
            if (langBadge) langBadge.classList.remove('hidden');
            if (langText) langText.textContent = `Summary generated in ${data.languageText || data.language}`;
        } else {
            if (langBadge) langBadge.classList.add('hidden');
        }

        resultTldr.textContent = data.tldr || "No TLDR found.";

        resultKeypoints.innerHTML = '';
        (data.keyPoints || []).forEach(kp => {
            const li = document.createElement('li');
            li.textContent = kp;
            resultKeypoints.appendChild(li);
        });

        resultDecisions.innerHTML = '';
        (data.decisions || []).forEach(d => {
            const li = document.createElement('li');
            li.textContent = d;
            resultDecisions.appendChild(li);
        });

        resultActions.innerHTML = '';
        (data.actionItems || []).forEach(ai => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${ai.task || '-'}</td>
                <td class="owner-cell">${ai.owner || 'Unassigned'}</td>
                <td class="date-cell">${ai.deadline || 'TBD'}</td>
            `;
            resultActions.appendChild(tr);
        });

        const sent = data.sentiment || {};
        sentimentBadge.textContent = `${sent.emoji || ''} ${sent.overall || 'Neutral'} (${sent.score || 0}/10)`;
        sentimentBadge.className = 'sentiment-badge';
        if (sent.score >= 7) sentimentBadge.classList.add('sentiment-good');
        else if (sent.score <= 4) sentimentBadge.classList.add('sentiment-bad');
        else sentimentBadge.classList.add('sentiment-neutral');
    }

    // --- Save Meeting ---
    btnSaveMeeting.addEventListener('click', () => {
        const title = inputTitle.value.trim() || "Untitled Meeting";
        const dateStr = inputDate.value || new Date().toISOString().split('T')[0];
        const duration = parseInt(inputDuration.value) || 0;
        const summaryDataStr = btnSaveMeeting.dataset.pendingSummary;

        if (!summaryDataStr) return;

        const newMeeting = {
            id: Date.now().toString(),
            title,
            date: dateStr,
            duration,
            summary: JSON.parse(summaryDataStr),
            status: 'Summarized' // Mock status
        };

        meetings.unshift(newMeeting); // Add to top
        localStorage.setItem('meetmind_meetings', JSON.stringify(meetings));

        switchView('dashboard');
    });

    function resetNewMeetingForm() {
        inputTitle.value = '';
        inputDate.value = new Date().toISOString().split('T')[0];
        inputDuration.value = '60';
        inputTranscript.value = '';

        setTranscriptTab('live-record');
        if (isRecording) stopRecording();
        finalTranscriptText = '';
        if (transcriptFinalSpan) transcriptFinalSpan.textContent = '';
        if (transcriptInterimSpan) transcriptInterimSpan.textContent = '';
        recordingSeconds = 0;
        if (recordTimer) recordTimer.textContent = '00:00';
        if (recordStatus) recordStatus.textContent = 'Click to start recording';

        resetBotFlow();

        currentUploadFile = null;
        if (uploadFileInput) uploadFileInput.value = '';
        if (uploadPreview) uploadPreview.classList.add('hidden');
        if (uploadDropzone) uploadDropzone.classList.remove('hidden');
        if (uploadErrorMsg) uploadErrorMsg.classList.add('hidden');

        aiResults.classList.add('hidden');
        aiLoading.classList.add('hidden');
        aiPlaceholder.classList.remove('hidden');
        delete btnSaveMeeting.dataset.pendingSummary;
    }

    // --- Dashboard Rendering ---
    function renderDashboard() {
        let prevMins = Array.from(meetingsTable?.querySelectorAll('td:nth-child(3)') || []).reduce((sum, td) => sum + parseInt(td.textContent) || 0, 0);
        let prevHours = prevMins / 60;
        let prevLen = (meetingsTable?.querySelectorAll('tr').length || 1) - 1; // approx

        const endMins = meetings.reduce((sum, m) => sum + (m.duration || 0), 0);
        const endHours = endMins / 60;

        animateValue(statsTotal, 0, meetings.length, 800);
        animateValue(statsHours, 0, endHours, 800);
        animateValue(statsSummaries, 0, meetings.length, 800);

        if (meetings.length === 0) {
            dashboardEmptyState.classList.remove('hidden');
            meetingsTable.classList.add('hidden');
        } else {
            dashboardEmptyState.classList.add('hidden');
            meetingsTable.classList.remove('hidden');

            meetingsTbody.innerHTML = '';
            meetings.forEach(m => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td style="font-weight: 600; color: #fff;">${m.title}</td>
                    <td>${m.date}</td>
                    <td>${m.duration} mins</td>
                    <td><span class="status-badge">${m.status}</span></td>
                    <td>
                        <button class="btn-icon view-dashboard-btn" data-id="${m.id}" style="color: #00D4AA;" title="View Data">
                            <span class="material-symbols-rounded" style="pointer-events: none;">visibility</span>
                        </button>
                    </td>
                `;
                meetingsTbody.appendChild(tr);
            });

            document.querySelectorAll('.view-dashboard-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    openMeetingDetail(e.target.getAttribute('data-id'));
                });
            });
        }
    }

    // --- Meetings List Rendering ---
    searchMeetingsInput.addEventListener('input', renderMeetingsList);
    sortMeetingsSelect.addEventListener('change', renderMeetingsList);

    function renderMeetingsList() {
        meetingsGrid.innerHTML = '';

        let filtered = [...meetings];

        const q = searchMeetingsInput.value.toLowerCase();
        if (q) {
            filtered = filtered.filter(m => m.title.toLowerCase().includes(q) || (m.summary && m.summary.tldr && m.summary.tldr.toLowerCase().includes(q)));
        }

        const sort = sortMeetingsSelect.value;
        if (sort === 'oldest') {
            filtered.sort((a, b) => new Date(a.date) - new Date(b.date));
        } else {
            filtered.sort((a, b) => new Date(b.date) - new Date(a.date));
        }

        if (filtered.length === 0) {
            meetingsGrid.classList.add('hidden');
            meetingsListEmpty.classList.remove('hidden');
        } else {
            meetingsGrid.classList.remove('hidden');
            meetingsListEmpty.classList.add('hidden');

            filtered.forEach(m => {
                const card = document.createElement('div');
                card.className = 'meeting-card';

                const s = m.summary || {};
                const sent = s.sentiment || {};
                const tag = deriveTag(m.title, s.tldr || '');

                const flags = { 'Hindi': '🇮🇳', 'Spanish': '🇪🇸', 'French': '🇫🇷', 'German': '🇩🇪', 'Arabic': '🇸🇦', 'Chinese': '🇨🇳', 'Japanese': '🇯🇵', 'Portuguese': '🇵🇹', 'Tamil': '🇮🇳', 'Telugu': '🇮🇳', 'Kannada': '🇮🇳' };
                const langBadge = (m.language && m.language !== 'English') ? `<span class="platform-badge" style="position:static; transform:none; display:inline-block; margin-left:8px; padding:2px 8px; background:rgba(0, 212, 170, 0.1); color:var(--accent-teal);">${flags[m.language] || '🌐'} ${m.language}</span>` : '';

                card.innerHTML = `
                    <div class="card-header">
                        <div>
                            <div style="display:flex; align-items:center;">
                                <h3 class="card-title" style="margin:0;">${m.title}</h3>
                                ${langBadge}
                            </div>
                            <div class="card-meta" style="margin-top:4px;">
                                <span>${m.date}</span> • <span>${m.duration}m</span> • <span>${sent.emoji || ''} ${sent.score || 0}/10</span>
                            </div>
                        </div>
                        <span class="card-tag">${tag}</span>
                    </div>
                    <div class="card-tldr">${s.tldr || 'No summary generated.'}</div>
                    <div class="card-actions">
                        <button class="btn-outline view-detail-btn" data-id="${m.id}">View Summary</button>
                        <button class="btn-outline view-chat-btn" style="background:var(--accent-teal); color:#0A0F1E; border-color:transparent;">Chat</button>
                    </div>
                `;

                meetingsGrid.appendChild(card);
            });

            document.querySelectorAll('.view-detail-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    openMeetingDetail(e.target.getAttribute('data-id'));
                });
            });
        }
    }

    // --- Meeting Detail Rendering ---
    function openMeetingDetail(id) {
        const meeting = meetings.find(m => m.id === id);
        if (!meeting) return;
        currentDetailMeeting = meeting;

        detailBreadcrumbName.textContent = meeting.title;
        detailTitle.textContent = meeting.title;
        detailDateSpan.textContent = meeting.date;
        detailDurationSpan.textContent = `${meeting.duration} mins`;

        const detailLangBadge = document.getElementById('detail-language');
        if (meeting.language && meeting.language !== 'English') {
            const flags = { 'Hindi': '🇮🇳', 'Spanish': '🇪🇸', 'French': '🇫🇷', 'German': '🇩🇪', 'Arabic': '🇸🇦', 'Chinese': '🇨🇳', 'Japanese': '🇯🇵', 'Portuguese': '🇵🇹', 'Tamil': '🇮🇳', 'Telugu': '🇮🇳', 'Kannada': '🇮🇳' };
            detailLangBadge.querySelector('.val').textContent = `${flags[meeting.language] || '🌐'} ${meeting.language}`;
            detailLangBadge.classList.remove('hidden');
        } else {
            if (detailLangBadge) detailLangBadge.classList.add('hidden');
        }

        const detailEmailBadge = document.getElementById('detail-email-badge');
        if (meeting.followUpEmail) {
            if (detailEmailBadge) detailEmailBadge.classList.remove('hidden');
        } else {
            if (detailEmailBadge) detailEmailBadge.classList.add('hidden');
        }

        const sent = meeting.summary && meeting.summary.sentiment ? meeting.summary.sentiment : {};
        detailSentiment.textContent = `${sent.emoji || ''} ${sent.overall || 'Neutral'} (${sent.score || 0}/10)`;
        detailSentiment.className = 'sentiment-badge';
        if (sent.score >= 7) detailSentiment.classList.add('sentiment-good');
        else if (sent.score <= 4) detailSentiment.classList.add('sentiment-bad');
        else detailSentiment.classList.add('sentiment-neutral');

        const sum = meeting.summary || {};

        detailTldr.textContent = sum.tldr || "No TLDR found.";

        detailKeypoints.innerHTML = '';
        (sum.keyPoints || []).forEach(kp => {
            const li = document.createElement('li'); li.textContent = kp; detailKeypoints.appendChild(li);
        });

        detailDecisions.innerHTML = '';
        (sum.decisions || []).forEach(d => {
            const li = document.createElement('li'); li.textContent = d; detailDecisions.appendChild(li);
        });

        // Kanban Populating
        kanbanTodo.innerHTML = '';
        kanbanInprogress.innerHTML = '';
        kanbanDone.innerHTML = '';

        const items = sum.actionItems || [];
        countTodo.textContent = items.length;

        let delayCount = 1;

        // Add stagger cards to meeting details
        const tldrCard = document.querySelector('.tldr-card');
        const p24Cards = document.querySelectorAll('.detail-cards > .split-layout > .card');
        const kanbanCard = document.querySelector('.kanban-container');

        [tldrCard, ...p24Cards, kanbanCard].forEach(c => {
            if (c) {
                c.classList.remove('stagger-card', 'stagger-1', 'stagger-2', 'stagger-3', 'stagger-4');
                void c.offsetWidth; // Reflow
                c.classList.add('stagger-card', `stagger-${delayCount++}`);
            }
        });

        items.forEach(ai => {
            const div = document.createElement('div');
            div.className = 'kanban-item';
            div.innerHTML = `
                <div class="kanban-item-task">${ai.task || 'Undefined task'}</div>
                <div class="kanban-item-meta">
                    <span style="color:var(--accent-teal); font-weight:600;">${ai.owner || 'Unassigned'}</span>
                    <span>${ai.deadline || 'TBD'}</span>
                </div>
            `;
            kanbanTodo.appendChild(div);
        });

        switchView('meeting-detail');
    }

    btnExportSummary.addEventListener('click', () => {
        if (!currentDetailMeeting || !currentDetailMeeting.summary) return;
        const s = currentDetailMeeting.summary;
        let md = `# ${currentDetailMeeting.title}\nDate: ${currentDetailMeeting.date}\n\n`;
        md += `## TL;DR\n${s.tldr}\n\n`;
        md += `## Key Points\n${(s.keyPoints || []).map(k => '- ' + k).join('\n')}\n\n`;
        md += `## Decisions\n${(s.decisions || []).map(d => '- ' + d).join('\n')}\n\n`;
        md += `## Action Items\n`;
        (s.actionItems || []).forEach(ai => {
            md += `- [ ] ${ai.task} (Owner: ${ai.owner}, Deadline: ${ai.deadline})\n`;
        });

        navigator.clipboard.writeText(md).then(() => {
            const orig = btnExportSummary.innerHTML;
            btnExportSummary.innerHTML = `<span class="material-symbols-rounded">check</span> Copied!`;
            setTimeout(() => { btnExportSummary.innerHTML = orig; }, 3000);
        });
    });

    // ============================================================
    // --- Chat Page Logic ----------------------------------------
    // ============================================================

    // Chat DOM elements
    const chatMeetingsList = document.getElementById('chat-meetings-list');
    const chatMeetingsEmpty = document.getElementById('chat-meetings-empty');
    const chatNoSelection = document.getElementById('chat-no-selection');
    const chatActive = document.getElementById('chat-active');
    const chatMessages = document.getElementById('chat-messages');
    const chatStartersEl = document.getElementById('chat-starters');
    const chatInput = document.getElementById('chat-input');
    const chatSendBtn = document.getElementById('chat-send-btn');
    const chatClearBtn = document.getElementById('chat-clear-btn');
    const chipTitle = document.getElementById('chip-title');
    const chipDate = document.getElementById('chip-date');
    const errorToast = document.getElementById('error-toast');
    const errorToastMsg = document.getElementById('error-toast-msg');

    // Chat state
    let chatSelectedMeeting = null;
    let chatHistory = []; // OpenRouter multi-turn: [{role, content}]
    let chatToastTimer = null;

    // --- Gemini SVG icon (for AI messages) ---
    function geminiIconSVG() {
        return `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M28 14C28 14 22 20 22 28C22 36 28 42 28 42C28 42 34 36 34 28C34 20 28 14 28 14Z" fill="url(#gi1)"/>
            <path d="M14 28C14 28 20 22 28 22C36 22 42 28 42 28C42 28 36 34 28 34C20 34 14 28 14 28Z" fill="url(#gi2)" opacity="0.85"/>
            <defs>
                <linearGradient id="gi1" x1="22" y1="14" x2="34" y2="42" gradientUnits="userSpaceOnUse">
                    <stop stop-color="#00D4AA"/><stop offset="1" stop-color="#0097FF"/>
                </linearGradient>
                <linearGradient id="gi2" x1="14" y1="28" x2="42" y2="28" gradientUnits="userSpaceOnUse">
                    <stop stop-color="#00D4AA"/><stop offset="1" stop-color="#A8C7FA"/>
                </linearGradient>
            </defs>
        </svg>`;
    }

    // --- Render chat meetings list in left panel ---
    function renderChatMeetingsList() {
        meetings = JSON.parse(localStorage.getItem('meetmind_meetings')) || [];
        chatMeetingsList.innerHTML = '';

        if (meetings.length === 0) {
            chatMeetingsList.classList.add('hidden');
            chatMeetingsEmpty.classList.remove('hidden');
            return;
        }

        chatMeetingsEmpty.classList.add('hidden');
        chatMeetingsList.classList.remove('hidden');

        meetings.forEach(m => {
            const item = document.createElement('div');
            item.className = 'chat-meeting-item';
            if (chatSelectedMeeting && chatSelectedMeeting.id === m.id) {
                item.classList.add('selected');
            }
            item.innerHTML = `
                <div class="chat-meeting-item-title">${m.title}</div>
                <div class="chat-meeting-item-date">${m.date}</div>
            `;
            item.addEventListener('click', () => selectChatMeeting(m, item));
            chatMeetingsList.appendChild(item);
        });
    }

    // --- Select a meeting to chat about ---
    function selectChatMeeting(meeting, itemEl) {
        // Deselect previous
        document.querySelectorAll('.chat-meeting-item').forEach(el => el.classList.remove('selected'));
        itemEl.classList.add('selected');

        // If same meeting, just ensure panel is visible
        if (chatSelectedMeeting && chatSelectedMeeting.id === meeting.id) return;

        chatSelectedMeeting = meeting;
        chatHistory = []; // Reset conversation

        // Update header chip
        chipTitle.textContent = meeting.title;
        chipDate.textContent = meeting.date;

        // Clear messages
        chatMessages.innerHTML = '';

        // Show/hide starters
        chatStartersEl.classList.remove('hidden');

        // Switch to active chat
        chatNoSelection.classList.add('hidden');
        chatActive.classList.remove('hidden');

        // Welcome message from AI
        addAIMessage(`Hi! I've loaded **${meeting.title}** (${meeting.date}). Feel free to ask me anything about this meeting — decisions, action items, sentiment, and more!`);
    }

    // --- Show/hide typing indicator ---
    let typingIndicatorEl = null;
    function showTypingIndicator() {
        const wrapper = document.createElement('div');
        wrapper.className = 'chat-msg ai';
        wrapper.id = 'typing-wrapper';

        const icon = document.createElement('div');
        icon.className = 'chat-ai-icon';
        icon.innerHTML = geminiIconSVG();

        const indicator = document.createElement('div');
        indicator.className = 'typing-indicator';
        indicator.innerHTML = `<div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>`;

        wrapper.appendChild(icon);
        wrapper.appendChild(indicator);
        chatMessages.appendChild(wrapper);
        typingIndicatorEl = wrapper;
        scrollToBottom();
    }

    function hideTypingIndicator() {
        if (typingIndicatorEl) {
            typingIndicatorEl.remove();
            typingIndicatorEl = null;
        }
    }

    // --- Add user message bubble ---
    function addUserMessage(text) {
        const wrapper = document.createElement('div');
        wrapper.className = 'chat-msg user';

        const bubble = document.createElement('div');
        bubble.className = 'chat-bubble';
        bubble.textContent = text;

        wrapper.appendChild(bubble);
        chatMessages.appendChild(wrapper);
        scrollToBottom();
    }

    // --- Add AI message bubble (supports basic markdown **bold** and line breaks) ---
    function addAIMessage(text) {
        const wrapper = document.createElement('div');
        wrapper.className = 'chat-msg ai';

        const icon = document.createElement('div');
        icon.className = 'chat-ai-icon';
        icon.innerHTML = geminiIconSVG();

        const bubble = document.createElement('div');
        bubble.className = 'chat-bubble';
        // Simple markdown: **bold**, newlines -> <br>
        bubble.innerHTML = text
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\n/g, '<br>');

        wrapper.appendChild(icon);
        wrapper.appendChild(bubble);
        chatMessages.appendChild(wrapper);
        scrollToBottom();
    }

    function scrollToBottom() {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    // --- Error toast ---
    function showErrorToast(msg) {
        errorToastMsg.textContent = msg;
        errorToast.classList.remove('hidden');
        if (chatToastTimer) clearTimeout(chatToastTimer);
        chatToastTimer = setTimeout(() => {
            errorToast.classList.add('hidden');
        }, 5000);
    }

    // --- Build system instruction with meeting data ---
    function buildSystemInstruction(meeting) {
        const summaryJson = JSON.stringify(meeting.summary || {}, null, 2);
        return `You are a helpful meeting assistant for MeetMind. The user is asking about the following meeting. Here is the full summary: ${summaryJson}. Answer questions accurately and helpfully based only on this meeting data. If something is not in the summary, say so politely. Keep responses concise and well-formatted. Use markdown bold (**text**) for emphasis where appropriate.`;
    }
    function trimTranscript(text, maxChars = 12000) {
        if (!text) return "";
        return text.length > maxChars ? text.slice(0, maxChars) : text;
    }

    // --- Send message to Gemini API ---
    async function sendChatMessage(userText) {
        if (!userText.trim()) return;
        if (!chatSelectedMeeting) return;

        if (!currentApiKey) {
            showErrorToast('Please set your OpenRouter API key in Settings first.');
            openSettings();
            return;
        }

        // Hide starters after first message
        chatStartersEl.classList.add('hidden');

        // Add user message to UI and history
        addUserMessage(userText);
        chatHistory.push({ role: 'user', content: userText });

        // Disable input while waiting
        chatInput.value = '';
        chatInput.disabled = true;
        chatSendBtn.disabled = true;

        showTypingIndicator();

        const systemInstruction = buildSystemInstruction(chatSelectedMeeting);

        try {
            if (chatHistory.length > 10) {
                chatHistory = chatHistory.slice(-10);
            }

            const requestBody = {
                model: "google/gemini-2.0-flash-001",
                messages: [
                    { role: "system", content: systemInstruction },
                    ...chatHistory
                ],
                max_tokens: 800 // ✅ ADD THIS
            };

            const response = await fetch(
                `https://openrouter.ai/api/v1/chat/completions`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + currentApiKey,
                        'HTTP-Referer': 'https://meetmind.app',
                        'X-Title': 'MeetMind'
                    },
                    body: JSON.stringify(requestBody)
                }
            );

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(response.status + ": " + errText);
            }

            const data = await response.json();
            const aiText = data.choices?.[0]?.message?.content || 'Sorry, I could not generate a response.';

            hideTypingIndicator();
            addAIMessage(aiText);

            // Add AI response to history
            chatHistory.push({ role: 'assistant', content: aiText });

        } catch (err) {
            console.error('Chat API error:', err);
            hideTypingIndicator();
            showApiError(err.message);
        } finally {
            chatInput.disabled = false;
            chatSendBtn.disabled = false;
            chatInput.focus();
        }
    }

    // --- Event: Send button ---
    chatSendBtn.addEventListener('click', () => {
        sendChatMessage(chatInput.value.trim());
    });

    // --- Event: Enter key in input ---
    chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendChatMessage(chatInput.value.trim());
        }
    });

    // --- Event: Starter chip clicks ---
    document.querySelectorAll('.starter-chip').forEach(chip => {
        chip.addEventListener('click', () => {
            const question = chip.dataset.question;
            sendChatMessage(question);
        });
    });

    // --- Event: Clear chat button ---
    chatClearBtn.addEventListener('click', () => {
        if (!chatSelectedMeeting) return;
        chatHistory = [];
        chatMessages.innerHTML = '';
        chatStartersEl.classList.remove('hidden');
        addAIMessage(`Chat cleared! I've still got **${chatSelectedMeeting.title}** loaded. What would you like to know?`);
    });

    // --- "Start Chat" button from meeting detail page ---
    const btnStartChat = document.getElementById('btn-start-chat');
    if (btnStartChat) {
        btnStartChat.addEventListener('click', () => {
            if (!currentDetailMeeting) return;
            switchView('chat');
            // Auto-select the meeting after the list renders
            setTimeout(() => {
                const items = document.querySelectorAll('.chat-meeting-item');
                items.forEach(item => {
                    const title = item.querySelector('.chat-meeting-item-title').textContent;
                    if (title === currentDetailMeeting.title) {
                        item.click();
                    }
                });
            }, 50);
        });
    }

    // --- "Generate Follow-up Email" feature ---
    const emailModal = document.getElementById('email-modal');
    const closeEmailModal = document.getElementById('close-email-modal');
    const btnGenerateEmail = document.getElementById('btn-generate-email');
    const emailLoading = document.getElementById('email-loading');
    const emailBodyEl = document.getElementById('email-body');
    const emailSubjectEl = document.getElementById('email-subject');
    const btnCopyEmailBody = document.getElementById('btn-copy-email-body');
    const btnCopyEmailAll = document.getElementById('btn-copy-email-all');
    const btnSaveEmail = document.getElementById('btn-save-email');
    const detailEmailBadge = document.getElementById('detail-email-badge');

    if (btnGenerateEmail) {
        btnGenerateEmail.addEventListener('click', async () => {
            if (!currentDetailMeeting) return;
            if (!currentApiKey) {
                alert('Please set your OpenRouter API Key in settings first.');
                openSettings();
                return;
            }

            emailModal.classList.remove('hidden');
            emailLoading.classList.remove('hidden');
            emailSubjectEl.value = '';
            emailBodyEl.value = '';
            btnSaveEmail.textContent = 'Save to meeting';

            const promptTemplate = `You are a professional business communication assistant. Write clear, concise follow-up emails.
Write a professional follow-up email based on this meeting summary. The email should:
- Have a clear subject line starting with 'Follow-up: '
- Open with a brief thank-you for attending
- Summarize the 2-3 most important decisions made
- List all action items clearly with owner names and deadlines (use a numbered list)
- Close with next steps and a professional sign-off
- Be warm but professional in tone
- Be concise — no longer than 250 words

Meeting Title: ${currentDetailMeeting.title}
Meeting Date: ${currentDetailMeeting.date}
Summary data: ${JSON.stringify(currentDetailMeeting.summary)}

Return ONLY a JSON object with two keys: subject (string) and body (string). No markdown.`;

            try {
                const apiPayload = {
                    model: "google/gemini-2.0-flash-001",
                    messages: [
                        {
                            role: "user",
                            content: `
                    Return STRICT JSON with keys:
                    subject, body
                    Summarize this meeting:

                    ${trimTranscript(promptTemplate)}
            `
                        }
                    ],
                    max_tokens: 800,
                    response_format: { type: "json_object" }
                };

                const response = await fetch(`https://openrouter.ai/api/v1/chat/completions`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + currentApiKey,
                        'HTTP-Referer': 'https://meetmind.app',
                        'X-Title': 'MeetMind'
                    },
                    body: JSON.stringify(apiPayload)
                });

                if (!response.ok) throw new Error("API Error: " + response.status);

                const data = await response.json();
                let jsonText = data.choices[0].message.content;

                // Remove markdown blocks
                jsonText = jsonText.replace(/```json/g, '').replace(/```/g, '').trim();

                // Try to extract ONLY JSON part
                const firstBrace = jsonText.indexOf('{');
                const lastBrace = jsonText.lastIndexOf('}');

                if (firstBrace !== -1 && lastBrace !== -1) {
                    jsonText = jsonText.substring(firstBrace, lastBrace + 1);
                }

                const emailData = JSON.parse(jsonText.trim());

                emailSubjectEl.value = emailData.subject || "Follow-up";
                emailBodyEl.value = emailData.body || "";

            } catch (error) {
                console.error("Email generation failed:", error);
                emailBodyEl.value = "Failed to generate email. Please check your API key and try again.";
            } finally {
                emailLoading.classList.add('hidden');
            }
        });
    }

    if (closeEmailModal) {
        closeEmailModal.addEventListener('click', () => emailModal.classList.add('hidden'));
    }

    if (emailModal) {
        emailModal.addEventListener('click', (e) => {
            if (e.target === emailModal) emailModal.classList.add('hidden');
        });
    }

    if (btnCopyEmailBody) {
        btnCopyEmailBody.addEventListener('click', () => {
            navigator.clipboard.writeText(emailBodyEl.value);
            const orig = btnCopyEmailBody.textContent;
            btnCopyEmailBody.textContent = 'Copied! ✓';
            setTimeout(() => btnCopyEmailBody.textContent = orig, 2000);
        });
    }

    if (btnCopyEmailAll) {
        btnCopyEmailAll.addEventListener('click', () => {
            const fullText = `Subject: ${emailSubjectEl.value}\n\n${emailBodyEl.value}`;
            navigator.clipboard.writeText(fullText);
            const orig = btnCopyEmailAll.textContent;
            btnCopyEmailAll.textContent = 'Copied! ✓';
            setTimeout(() => btnCopyEmailAll.textContent = orig, 2000);
        });
    }

    if (btnSaveEmail) {
        btnSaveEmail.addEventListener('click', () => {
            if (currentDetailMeeting) {
                currentDetailMeeting.followUpEmail = emailBodyEl.value;
                saveMeetings();
                btnSaveEmail.textContent = 'Saved! ✓';
                const badge = document.getElementById('detail-email-badge');
                if (badge) badge.classList.remove('hidden');
            }
        });
    }

    // --- Initialization ---
    renderDashboard();
});
