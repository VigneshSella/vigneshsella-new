// get the ninja-keys element
const ninja = document.querySelector('ninja-keys');

// add the home and posts menu items
ninja.data = [{
    id: "nav-about",
    title: "about",
    section: "Navigation",
    handler: () => {
      window.location.href = "/";
    },
  },{id: "nav-blog",
          title: "blog",
          description: "",
          section: "Navigation",
          handler: () => {
            window.location.href = "/blog/";
          },
        },{id: "nav-publications",
          title: "publications",
          description: "Publications and preprints in reverse chronological order. See also my Google Scholar profile.",
          section: "Navigation",
          handler: () => {
            window.location.href = "/publications/";
          },
        },{id: "nav-projects",
          title: "projects",
          description: "Research projects, interactive demos, and things I built for fun.",
          section: "Navigation",
          handler: () => {
            window.location.href = "/projects/";
          },
        },{id: "nav-cv",
          title: "CV",
          description: "",
          section: "Navigation",
          handler: () => {
            window.location.href = "/cv/";
          },
        },{id: "post-joining-google-x-the-moonshot-factory-as-an-ai-resident",
        
          title: "Joining Google X, the Moonshot Factory as an AI Resident",
        
        description: "Joining X, the Moonshot Factory as an AI/ML Resident, working on projects at the intersection of AI, finance, decarbonization, and climate.",
        section: "Posts",
        handler: () => {
          
            window.location.href = "/blog/2025/google-x-moonshot/";
          
        },
      },{id: "news-french-merit-award",
          title: 'French Merit Award',
          description: "",
          section: "News",handler: () => {
              window.location.href = "/news/2019-04-french-merit-award/";
            },},{id: "news-student-sustainability-grant",
          title: 'Student Sustainability Grant',
          description: "",
          section: "News",handler: () => {
              window.location.href = "/news/2019-10-student-sustainability-grant/";
            },},{id: "news-research-support-grant",
          title: 'Research Support Grant',
          description: "",
          section: "News",handler: () => {
              window.location.href = "/news/2019-11-research-support-grant/";
            },},{id: "news-william-r-schowalter-scholarship",
          title: 'William R. Schowalter Scholarship',
          description: "",
          section: "News",handler: () => {
              window.location.href = "/news/2020-02-schowalter/";
            },},{id: "news-aiaa-propulsion-and-energy-2020-forum",
          title: 'AIAA Propulsion and Energy 2020 Forum',
          description: "",
          section: "News",handler: () => {
              window.location.href = "/news/2020-08-aiaa-propulsion-energy/";
            },},{id: "news-uiuc-aerospace-engineering-article",
          title: 'UIUC Aerospace Engineering article',
          description: "",
          section: "News",handler: () => {
              window.location.href = "/news/2020-08-uiuc-aerospace-article/";
            },},{id: "news-aiaa-scitech-2023",
          title: 'AIAA SciTech 2023',
          description: "",
          section: "News",handler: () => {
              window.location.href = "/news/2023-01-aiaa-scitech/";
            },},{id: "news-wccm-2024",
          title: 'WCCM 2024',
          description: "",
          section: "News",handler: () => {
              window.location.href = "/news/2024-07-wccm/";
            },},{id: "news-more24",
          title: 'MORe24',
          description: "",
          section: "News",handler: () => {
              window.location.href = "/news/2024-09-more24/";
            },},{id: "news-aiaa-scitech-2025",
          title: 'AIAA SciTech 2025',
          description: "",
          section: "News",handler: () => {
              window.location.href = "/news/2025-01-aiaa-scitech/";
            },},{id: "news-joining-x-the-moonshot-factory-as-an-ai-ml-resident",
          title: 'Joining X, the Moonshot Factory as an AI/ML Resident!',
          description: "",
          section: "News",},{id: "news-google-belonging-award",
          title: 'Google Belonging Award',
          description: "",
          section: "News",handler: () => {
              window.location.href = "/news/2025-04-google-belonging-award/";
            },},{id: "news-published-a-journal-article-in-the-springer-nature-journal-of-machine-learning-for-computational-science-and-engineering-special-issue",
          title: 'Published a journal article in the Springer Nature Journal of Machine Learning for...',
          description: "",
          section: "News",},{id: "news-officially-a-phd-candidate",
          title: 'Officially a PhD Candidate!',
          description: "",
          section: "News",},{id: "news-aiaa-scitech-2027-best-paper-award-finalist",
          title: 'AIAA SciTech 2027 Best Paper Award finalist',
          description: "",
          section: "News",handler: () => {
              window.location.href = "/news/2026-12-scitech-2027-finalist/";
            },},{id: "projects-optimal-control-of-quadcopters-and-robonauts",
          title: 'Optimal Control of Quadcopters and Robonauts',
          description: "Real-time control systems for a simulated quadcopter and two-wheeled robot using state-space dynamics, LQR, and hill-climbing optimization.",
          section: "Projects",handler: () => {
              window.location.href = "/projects/control-optimization/";
            },},{id: "projects-lecturegpt-an-open-source-gpt-3-based-ai-assistant",
          title: 'LectureGPT: an open-source GPT-3 based AI-assistant',
          description: "A LLM fine-tuned on course lecture notes with retrieval augmented generation, creating a conversational AI-assistant for students to ask specific questions about their course material.",
          section: "Projects",handler: () => {
              window.location.href = "/projects/lecturegpt/";
            },},{id: "projects-multifidelity-linear-regression-mflr-demo",
          title: 'Multifidelity Linear Regression (MFLR) Demo',
          description: "Live interactive visualization of the surface pressure field upon a hypersonic vehicle, calculated on-the-fly by MFLR methods.",
          section: "Projects",handler: () => {
              window.location.href = "/projects/mflr-demo/";
            },},{id: "projects-development-of-a-nytrox-paraffin-hybrid-rocket-engine",
          title: 'Development of a Nytrox-Paraffin Hybrid Rocket Engine',
          description: "Student-led project to develop a hybrid rocket engine using a novel Nytrox-paraffin oxidizer and fuel combination, featured in the news.",
          section: "Projects",handler: () => {
              window.location.href = "/projects/nytrox-rocket/";
            },},{id: "projects-automating-scientific-knowledge-extraction-and-modeling-askem",
          title: 'Automating Scientific Knowledge Extraction and Modeling (ASKEM)',
          description: "DARPA&#39;s ASKEM program: AI tools to create, sustain, and enhance complex models and simulators. Built and tested the Python backend for PyCIEMSS using ODE-based climate and COVID-19 epidemiology models.",
          section: "Projects",handler: () => {
              window.location.href = "/projects/darpa-askem/";
            },},{id: "projects-cylinder-wake-with-mf-opinf",
          title: 'Cylinder wake with MF-OpInf',
          description: "Live reduced-order models of two-dimensional flow past a cylinder with a parametrized inlet pulse, from MF-OpInf (AIAA SciTech 2027).",
          section: "Projects",handler: () => {
              window.location.href = "/projects/mf-opinf-cylinder-wake/";
            },},{
        id: 'social-cv',
        title: 'CV',
        section: 'Socials',
        handler: () => {
          window.open("/assets/pdf/Vignesh_Sella_CV.pdf", "_blank");
        },
      },{
        id: 'social-email',
        title: 'email',
        section: 'Socials',
        handler: () => {
          window.open("mailto:%76%73%65%6C%6C%61@%75%74%65%78%61%73.%65%64%75", "_blank");
        },
      },{
        id: 'social-github',
        title: 'GitHub',
        section: 'Socials',
        handler: () => {
          window.open("https://github.com/VigneshSella", "_blank");
        },
      },{
        id: 'social-x',
        title: 'X',
        section: 'Socials',
        handler: () => {
          window.open("https://twitter.com/vsella2", "_blank");
        },
      },{
        id: 'social-linkedin',
        title: 'LinkedIn',
        section: 'Socials',
        handler: () => {
          window.open("https://www.linkedin.com/in/vignesh-sella", "_blank");
        },
      },{
        id: 'social-scholar',
        title: 'Google Scholar',
        section: 'Socials',
        handler: () => {
          window.open("https://scholar.google.com/citations?user=WjrNUIUAAAAJ", "_blank");
        },
      },{
        id: 'social-rss',
        title: 'RSS Feed',
        section: 'Socials',
        handler: () => {
          window.open("/feed.xml", "_blank");
        },
      },{
      id: 'light-theme',
      title: 'Change theme to light',
      description: 'Change the theme of the site to Light',
      section: 'Theme',
      handler: () => {
        setThemeSetting("light");
      },
    },
    {
      id: 'dark-theme',
      title: 'Change theme to dark',
      description: 'Change the theme of the site to Dark',
      section: 'Theme',
      handler: () => {
        setThemeSetting("dark");
      },
    },
    {
      id: 'system-theme',
      title: 'Use system default theme',
      description: 'Change the theme of the site to System Default',
      section: 'Theme',
      handler: () => {
        setThemeSetting("system");
      },
    },];
