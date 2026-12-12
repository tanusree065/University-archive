# Appendix B: Sample MongoDB JSON Dump

The following JSON documents illustrate the exact structure stored in MongoDB Atlas for the `users` and `projects` collections, matching `server/models/User.js` and `server/models/Project.js`.

---

## B.1 `users` Collection Sample

```json
[
  {
    "_id": "67a1f2c9b4d1e80012a4b101",
    "name": "Alice Rahman",
    "email": "alice.rahman@uniarchive.edu",
    "password": "$2a$10$9xK7vP3qL1mN8zR2wT4yHuO5eB6cD7fG8hI9jK0lM1nO2pQ3rS4tU",
    "role": "student",
    "department": "Computer Science",
    "createdAt": "2026-10-12T09:15:00.000Z"
  },
  {
    "_id": "67a1f2c9b4d1e80012a4b102",
    "name": "Tanvir Ahmed",
    "email": "tanvir.ahmed@uniarchive.edu",
    "password": "$2a$10$7aB8cD9eF0gH1iJ2kL3mNuP4qR5sT6uV7wX8yZ9aB0cD1eF2gH3iJ",
    "role": "student",
    "department": "Electrical Engineering",
    "createdAt": "2026-10-14T11:30:00.000Z"
  },
  {
    "_id": "67a1f2c9b4d1e80012a4b103",
    "name": "Dr. Farhana Kabir",
    "email": "farhana.kabir@uniarchive.edu",
    "password": "$2a$10$4mN5oP6qR7sT8uV9wX0yZuA1bC2dE3fG4hI5jK6lM7nO8pQ9rS0tU",
    "role": "teacher",
    "department": "Computer Science",
    "createdAt": "2026-10-01T08:00:00.000Z"
  }
]
```

---

## B.2 `projects` Collection Sample

```json
[
  {
    "_id": "67a20410b4d1e80012a4c201",
    "title": "Autonomous Campus Delivery Robot Using Computer Vision",
    "description": "Design and implementation of an autonomous wheeled delivery robot that navigates university walkways using stereo computer vision, SLAM mapping, and real-time obstacle avoidance.",
    "technology": ["ROS2", "Python", "OpenCV", "SLAM"],
    "department": "Computer Science",
    "batch": "2022",
    "year": "4th Year",
    "githubLink": "https://github.com/alice-rahman/campus-delivery-robot",
    "document": {
      "filename": "project-1795625870676-559538059.pdf",
      "originalName": "Campus_Delivery_Robot_Final_Report.pdf",
      "mimeType": "application/pdf",
      "size": 2481920,
      "fileType": "pdf"
    },
    "uploadedBy": "67a1f2c9b4d1e80012a4b101",
    "uploadDate": "2026-11-18T14:22:10.000Z",
    "status": "Reviewed",
    "teacherComment": "Strong experimental validation on outdoor walkways and clean ROS2 node architecture.",
    "marks": 93,
    "similarityReport": {
      "maxScore": 0.142,
      "maxPercent": 14,
      "isFlagged": false,
      "threshold": 0.4,
      "checkedAt": "2026-11-18T14:22:09.850Z",
      "matches": []
    }
  },
  {
    "_id": "67a20944b4d1e80012a4c202",
    "title": "Smart Microgrid Inverter Control for Campus Solar Arrays",
    "description": "Closed-loop inverter control and MPPT optimization for hybrid rooftop solar microgrids, reducing harmonic distortion under variable load conditions.",
    "technology": ["MATLAB", "Simulink", "C++"],
    "department": "Electrical Engineering",
    "batch": "2023",
    "year": "3rd Year",
    "githubLink": "https://github.com/tanvir-ahmed/microgrid-inverter-mppt",
    "document": {
      "filename": "project-1795701120411-918273645.docx",
      "originalName": "Microgrid_Inverter_Thesis_Draft.docx",
      "mimeType": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "size": 1142800,
      "fileType": "docx"
    },
    "uploadedBy": "67a1f2c9b4d1e80012a4b102",
    "uploadDate": "2026-11-24T10:05:42.000Z",
    "status": "Reviewed",
    "teacherComment": "Well-structured simulation results; consider adding hardware-in-the-loop measurements.",
    "marks": 88,
    "similarityReport": {
      "maxScore": 0.085,
      "maxPercent": 9,
      "isFlagged": false,
      "threshold": 0.4,
      "checkedAt": "2026-11-24T10:05:41.910Z",
      "matches": []
    }
  },
  {
    "_id": "67a2118fb4d1e80012a4c203",
    "title": "Autonomous Campus Delivery Robot with Computer Vision",
    "description": "Building an autonomous wheeled delivery robot navigating university walkways using stereo computer vision and SLAM.",
    "technology": ["ROS2", "Python", "OpenCV"],
    "department": "Electrical Engineering",
    "batch": "2023",
    "year": "4th Year",
    "githubLink": "",
    "document": {
      "filename": "",
      "originalName": "",
      "mimeType": "",
      "size": 0,
      "fileType": ""
    },
    "uploadedBy": "67a1f2c9b4d1e80012a4b102",
    "uploadDate": "2026-12-03T16:40:15.000Z",
    "status": "Pending",
    "teacherComment": "",
    "marks": null,
    "similarityReport": {
      "maxScore": 0.7812,
      "maxPercent": 78,
      "isFlagged": true,
      "threshold": 0.4,
      "checkedAt": "2026-12-03T16:40:14.720Z",
      "matches": [
        {
          "projectId": "67a20410b4d1e80012a4c201",
          "title": "Autonomous Campus Delivery Robot Using Computer Vision",
          "department": "Computer Science",
          "similarity": 0.7812,
          "similarityPercent": 78
        }
      ]
    }
  }
]
```
