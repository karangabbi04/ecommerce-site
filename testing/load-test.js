import http from 'k6/http';
import { check, sleep } from 'k6';


export const options = {
    
   vus: 100, // Number of virtual users


   stages: [
     { duration: '30s', target: 10 }, // Ramp-up to 10 users over 10 seconds
     { duration: '10s', target: 10 }, // Stay at 10 users for 10 seconds
     { duration: '10s', target: 0 }, // Ramp-down to 0 users over 10 seconds
   ],
};

export default function () {
  const res = http.get('http://localhost:8000/api/v1/products'); // Replace with your API endpoint                
  
  check(res, {
    'status is 200': (r) => r.status === 200,

  });

  sleep(2); // Simulate user think time
}