import axios from "axios";

const API = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "https://13.201.83.173.sslip.io/api",
    withCredentials: true, // sends cookies (refreshToken) automatically
});

//Automatically attach JWT token to header if usr is logged in

API.interceptors.request.use((req)=> {
    const token = localStorage.getItem("accessToken");

    if(token){
        req.headers.Authorization = `Bearer ${token}`;
    }

    return req;
});

export default API;